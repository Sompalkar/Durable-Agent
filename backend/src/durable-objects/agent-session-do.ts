/**
 * AgentSessionDO — one Durable Object per chat session.
 *
 * This is the agent's home. It holds the conversation in SQLite, runs the agent
 * loop, and streams events straight to the browser. Because the object lives on
 * Cloudflare's edge near whoever created it, there is no VM to boot before the
 * first token and nothing to keep warm between turns.
 *
 * It runs turns two ways: interactively (SSE, driven by the user) and headlessly
 * (driven by the scheduler, with nobody watching). Both go through the same
 * loop, so a background run is a real turn — it reads files, saves memories, and
 * lands in the transcript exactly like one you typed.
 */

import { DurableObject } from 'cloudflare:workers';
import Anthropic from '@anthropic-ai/sdk';
import { fetchBudget, fetchGitHubToken, reportTurn } from '../auth/api-client';
import { GitHubClient } from '../github/client';
import { describeAgentError } from '../agent/errors';
import { addUsage, EMPTY_USAGE, estimateCostUsd } from '../agent/pricing';
import { runAgentTurn } from '../agent/runner';
import {
	DEFAULT_EFFORT,
	DEFAULT_MODEL,
	isSelectableModel,
	isValidEffort,
	isValidModel,
} from '../agent/models';
import { createSandbox, type SandboxProvider } from '../agent/sandbox';
import { recordForReplay } from '../agent/replay';
import { isUserTurn, resolveForkPoint, type ForkPoint } from './fork-point';
import { DEFAULT_RUNTIME, isRuntime, keepsSandboxWarm, type Runtime } from '../agent/runtime';
import type { SandboxStatus, SessionPreview, ShellEvent } from '../types';
import { SandboxWorkspace } from '../agent/workspace/sandbox-workspace';
import { isAgentAuthored } from '../agent/tool-runtime';
import { listListeningPorts, listProcesses, stopProcess } from '../agent/processes';
import { runBrowserAction, type BrowserAction, type BrowserView } from '../agent/browser';
import {
	DESKTOP_PORT,
	desktopStatus,
	openOnDesktop,
	startDesktop,
	stopDesktop,
	type DesktopStatus,
} from '../agent/desktop';
import type { CommandRecord, RepoContext, ToolContext } from '../agent/tool-runtime';
import type {
	AgentEvent,
	ForkSeed,
	PlanStep,
	Proposal,
	SessionSummary,
	SessionUsage,
	StoredPullRequest,
	StoredRepo,
	ToolRecord,
	TranscriptMessage,
	TurnSegment,
} from '../types';
import type { BrainDO } from './brain-do';
import type { SchedulerDO } from './scheduler-do';
import type { WorkspaceDO } from './workspace-do';

/**
 * How many repository facts are loaded into a turn.
 *
 * Tighter than personal recall: repo knowledge is only relevant while a repo is
 * attached, and it competes for the same context as the code itself.
 */
/** Matches the signed link's lifetime, so a stored preview never outlives it. */
const PREVIEW_TTL_MS = 3_600_000;

const REPO_RECALL_LIMIT = 25;

/**
 * Ceiling for one hand-typed command.
 * Longer than the agent's own, because a person watching output is willing to
 * wait for an install in a way an autonomous loop should not be.
 */
const SHELL_TIMEOUT_SECONDS = 180;

interface MessageRow extends Record<string, SqlStorageValue> {
	id: number;
	role: string;
	content: string;
	created_at: number;
}

interface TranscriptRow extends Record<string, SqlStorageValue> {
	id: number;
	role: string;
	text: string;
	tools: string | null;
	segments: string | null;
	trigger: string | null;
	created_at: number;
}

export class AgentSessionDO extends DurableObject<Env> {
	/** Guards against two turns running in the same session at once. */
	private running = false;

	/**
	 * Set by requestStop() and read by the turn between steps.
	 *
	 * In memory rather than in storage, which is exactly right: it only means
	 * anything to the turn currently in flight, and an object that restarts has
	 * no turn left to stop. A stop arrives as a separate request into this same
	 * object, and lands while the turn is parked awaiting the model.
	 */
	private stopRequested = false;

	/**
	 * The current turn, replayable.
	 *
	 * A browser that reloads mid-turn used to lose the turn entirely: the events
	 * only ever existed in the response body it just dropped. Keeping them here
	 * means a new connection can be handed everything that has happened so far
	 * and then carry on live.
	 *
	 * In memory, deliberately. This is worth exactly as long as the turn lasts,
	 * and an object that restarts has no turn left to replay.
	 */
	private turnEvents: AgentEvent[] = [];

	/** Connections watching the current turn, besides the one that started it. */
	private watchers = new Set<(event: AgentEvent) => void>();

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		this.migrate();
	}

	private migrate(): void {
		const sql = this.ctx.storage.sql;

		sql.exec(`
			CREATE TABLE IF NOT EXISTS meta (
				key   TEXT PRIMARY KEY,
				value TEXT NOT NULL
			);
		`);
		// Raw Anthropic message params — the context we resend on every turn.
		sql.exec(`
			CREATE TABLE IF NOT EXISTS messages (
				id         INTEGER PRIMARY KEY AUTOINCREMENT,
				role       TEXT    NOT NULL,
				content    TEXT    NOT NULL,
				created_at INTEGER NOT NULL
			);
		`);
		// A flattened, render-ready view of the same conversation for the UI,
		// including the tool timeline so replayed history shows the work.
		sql.exec(`
			CREATE TABLE IF NOT EXISTS transcript (
				id         INTEGER PRIMARY KEY AUTOINCREMENT,
				role       TEXT    NOT NULL,
				text       TEXT    NOT NULL,
				tools      TEXT,
				segments   TEXT,
				trigger    TEXT,
				created_at INTEGER NOT NULL
			);
		`);
		// Objects created before ordered segments existed keep working: the
		// column is added if missing, and rows without it fall back to text+tools.
		try {
			sql.exec('ALTER TABLE transcript ADD COLUMN segments TEXT');
		} catch {
			// Already present.
		}
	}

	// ------------------------------------------------------------- lifecycle

	/**
	 * Called once when the session is created. Safe to call repeatedly.
	 *
	 * `model` and `effort` are the account's saved defaults, passed in by the
	 * caller rather than read from anywhere here. The Worker has them from the
	 * browser, which already knows the signed-in user's settings — so applying
	 * them costs nothing, where fetching the profile from the API would add a
	 * network hop to every session creation.
	 *
	 * They are only ever applied at creation. Changing your default later must
	 * not silently re-point sessions you are already in the middle of.
	 */
	async init(options: {
		sessionId: string;
		title: string;
		userId: string;
		model?: string;
		effort?: string;
	}): Promise<SessionSummary> {
		if (!this.getMeta('sessionId')) {
			this.setMeta('sessionId', options.sessionId);
			this.setMeta('title', options.title);
			this.setMeta('createdAt', String(Date.now()));
			this.setMeta('updatedAt', String(Date.now()));

			// Validated rather than trusted: these arrive from a browser, and an
			// unknown model would fail at the API with a much worse error than
			// quietly falling back to the deployment default.
			if (options.model && isSelectableModel(options.model)) {
				this.setMeta('model', options.model);
			}
			if (options.effort && isValidEffort(options.effort)) {
				this.setMeta('effort', options.effort);
			}
		}
		// Recorded so the object can address its owner's workspace, memory, and
		// scheduler later — including from an alarm, where there is no request to
		// read a cookie from.
		this.setMeta('userId', options.userId);
		return this.summary();
	}

	/** The account this session belongs to. */
	private userId(): string {
		return this.getMeta('userId') ?? 'anonymous';
	}

	// ------------------------------------------------------------ repository

	/**
	 * Attach a repository to this session.
	 *
	 * Note what is *not* stored: the clone URL, because it carries the user's
	 * GitHub token. Only the coordinates are persisted, and the token is fetched
	 * fresh from the main API on each turn and injected then. A credential in
	 * Durable Object storage would outlive the user revoking it.
	 */
	async attachRepo(repo: StoredRepo): Promise<void> {
		this.setMeta('repo', JSON.stringify(repo));
		// A new task starts from a clean diff.
		this.setMeta('changedPaths', '[]');
		this.setMeta('commands', '[]');
	}

	/** Remember the pull request this session opened, so it can be watched. */
	async attachPullRequest(pull: StoredPullRequest): Promise<void> {
		this.setMeta('pullRequest', JSON.stringify(pull));
	}

	async pullRequest(): Promise<StoredPullRequest | null> {
		const stored = this.getMeta('pullRequest');
		return stored ? (JSON.parse(stored) as StoredPullRequest) : null;
	}

	/**
	 * Answer whatever a reviewer has said since the last pass.
	 *
	 * Driven by an alarm, which is the whole point: the container that opened the
	 * pull request was destroyed the moment that turn ended, possibly days ago.
	 * Nothing is resumed — the diff is rebuilt from this object's own record of
	 * what changed, a fresh sandbox is checked out underneath it, and the work
	 * continues. The machine was never the thing that mattered.
	 */
	async runReviewPass(trigger: string): Promise<{ text: string; ok: boolean }> {
		const [pull, repo] = await Promise.all([this.pullRequest(), this.repo()]);
		if (!pull || !repo) return { text: 'Skipped: no pull request to watch.', ok: false };
		if (this.running) return { text: 'Skipped: a turn was already running.', ok: false };

		const credentials = await fetchGitHubToken(this.env, this.userId()).catch(() => null);
		if (!credentials) return { text: 'Skipped: GitHub is no longer connected.', ok: false };

		const [owner, name] = repo.fullName.split('/') as [string, string];
		const client = new GitHubClient(credentials.token, owner, name);

		const comments = await client.reviewComments(
			pull.number,
			credentials.login,
			pull.reviewedThrough ?? undefined,
		);
		if (comments.length === 0) return { text: 'No new review comments.', ok: true };

		// Marked as read before the work, not after. A turn that crashes halfway
		// must not leave the agent answering the same review on every alarm — a
		// missed comment is recoverable, an infinite loop on a paid API is not.
		const newest = comments[comments.length - 1]?.createdAt ?? pull.reviewedThrough;
		await this.attachPullRequest({ ...pull, reviewedThrough: newest });

		const prompt = [
			`A reviewer has left ${comments.length} comment${comments.length === 1 ? '' : 's'} on pull request #${pull.number}.`,
			'Address them in the code. Do not argue with the reviewer, and do not make changes they did not ask for.',
			'',
			...comments.map((comment) =>
				comment.path
					? `- ${comment.author} on ${comment.path}:${comment.line ?? '?'} — ${comment.body}`
					: `- ${comment.author} — ${comment.body}`,
			),
			'',
			'When you are done, verify the change the same way you did originally.',
		].join('\n');

		const before = new Set(await this.changedPaths());
		const result = await this.runHeadless(prompt, trigger);
		if (!result.ok) return result;

		// Push whatever the turn touched onto the same branch. Everything the
		// agent has ever changed goes up, not just this pass — the branch is a
		// snapshot of the work, not a log of the passes.
		const changed = await this.changedPaths();
		const workspace = this.workspaceStub();
		const changes = await Promise.all(
			changed.map(async (path) => {
				const file = await workspace.read(path).catch(() => null);
				return { path: path.replace(/^\//, ''), content: file?.content ?? null };
			}),
		);

		try {
			await client.commitToBranch({
				branch: pull.branch,
				message: `Address review feedback on #${pull.number}`,
				changes,
			});
			await client.comment(
				pull.number,
				`Pushed a change addressing the ${comments.length} comment${comments.length === 1 ? '' : 's'} above.\n\n${result.text.slice(0, 1_000)}`,
			);
		} catch (error) {
			return {
				text: `Made the change but could not push it: ${error instanceof Error ? error.message : 'unknown error'}`,
				ok: false,
			};
		}

		const added = changed.filter((path) => !before.has(path)).length;
		return {
			text: `Addressed ${comments.length} comment${comments.length === 1 ? '' : 's'} and pushed to ${pull.branch}${added > 0 ? ` (${added} new file${added === 1 ? '' : 's'})` : ''}.`,
			ok: true,
		};
	}

	async repo(): Promise<StoredRepo | null> {
		const stored = this.getMeta('repo');
		return stored ? (JSON.parse(stored) as StoredRepo) : null;
	}

	/**
	 * The files the agent has changed relative to the checkout.
	 *
	 * This is the diff, and it is the reason the sandbox can be destroyed after
	 * every turn: the container is disposable, this list is not.
	 */
	async changedPaths(): Promise<string[]> {
		return parseJson<string[]>(this.getMeta('changedPaths'), []);
	}

	/** Commands run across the whole task, cited as evidence in the pull request. */
	async commands(): Promise<CommandRecord[]> {
		return parseJson<CommandRecord[]>(this.getMeta('commands'), []);
	}

	async summary(): Promise<SessionSummary> {
		const [row] = this.ctx.storage.sql
			.exec<{ count: number }>('SELECT COUNT(*) AS count FROM transcript')
			.toArray();

		return {
			id: this.getMeta('sessionId') ?? '',
			title: this.getMeta('title') ?? 'Untitled session',
			createdAt: Number(this.getMeta('createdAt') ?? Date.now()),
			updatedAt: Number(this.getMeta('updatedAt') ?? Date.now()),
			messageCount: row?.count ?? 0,
			usage: this.getUsage(),
			proposals: this.getProposals(),
			plan: this.getPlan(),
			turnsUsed: Number(this.getMeta('turnsUsed') ?? 0),
			turnLimit: this.turnLimit(),
			model: this.model(),
			effort: this.effort(),
			runtime: this.runtime(),
			preview: this.preview(),
			running: this.running,
			container: this.containerState(),
		};
	}

	/**
	 * Whether a container is up right now, read from meta alone.
	 *
	 * Deliberately not `sandboxStatus()`, which lists processes and ports by
	 * running commands *inside* the container — that costs real money and is why
	 * it is only polled while a panel showing it is open. The header needs one
	 * bit, and the object already knows it: an id is recorded when a container
	 * boots and deleted when it is disposed.
	 */
	private containerState(): { running: boolean; startedAt: number | null } {
		if (!this.getMeta('sandboxId')) return { running: false, startedAt: null };
		return {
			running: true,
			startedAt: Number(this.getMeta('sandboxStartedAt') ?? 0) || null,
		};
	}

	/**
	 * The last exposed port, dropped once its link has expired — or once the
	 * container it pointed at is gone. A signed link outlives its sandbox by up
	 * to an hour, and serving one after the sandbox is replaced shows the user a
	 * 404 from the provider where their app used to be.
	 */
	private preview(): SessionPreview | null {
		const raw = this.getMeta('preview');
		if (!raw) return null;
		try {
			const { sandboxId, ...stored } = JSON.parse(raw) as SessionPreview & { sandboxId?: string };
			if (sandboxId && sandboxId !== this.getMeta('sandboxId')) return null;
			return stored.expiresAt > Date.now() ? stored : null;
		} catch {
			return null;
		}
	}

	/**
	 * Which runtime this session uses. Defaults to the cheap one — a user who has
	 * not asked for a warm container should never be billed for one.
	 */
	private runtime(): Runtime {
		const stored = this.getMeta('runtime');
		return stored && isRuntime(stored) ? stored : DEFAULT_RUNTIME;
	}

	/** The model this session runs on. Falls back to the deployment default. */
	private model(): string {
		const stored = this.getMeta('model');
		if (stored && isSelectableModel(stored)) return stored;
		const configured = this.env.AGENT_MODEL || '';
		return isValidModel(configured) ? configured : DEFAULT_MODEL;
	}

	private effort(): string {
		const stored = this.getMeta('effort');
		if (stored && isValidEffort(stored)) return stored;
		const configured = this.env.AGENT_EFFORT || '';
		return isValidEffort(configured) ? configured : DEFAULT_EFFORT;
	}

	/** Switch model, effort or runtime mid-session — takes effect on the next turn. */
	async configure(options: {
		model?: string;
		effort?: string;
		runtime?: string;
	}): Promise<SessionSummary> {
		if (options.model !== undefined) {
			if (!isSelectableModel(options.model)) throw new Error(`Unknown model: ${options.model}`);
			this.setMeta('model', options.model);
		}
		if (options.effort !== undefined) {
			if (!isValidEffort(options.effort)) throw new Error(`Unknown effort: ${options.effort}`);
			this.setMeta('effort', options.effort);
		}
		if (options.runtime !== undefined) {
			if (!isRuntime(options.runtime)) throw new Error(`Unknown runtime: ${options.runtime}`);
			// Dropping to the cheap runtime has to take effect now, not next turn.
			// Otherwise a user turning it off keeps paying for the warm container
			// until they happen to send another message.
			if (!keepsSandboxWarm(options.runtime)) await this.disposeSandbox();
			this.setMeta('runtime', options.runtime);
		}
		return this.summary();
	}

	/**
	 * Destroy this session's container, if it has one.
	 *
	 * Safe to call when there is none. Failure is ignored on purpose: the
	 * provider's own idle timeout will reap anything left behind, and a dead
	 * container must never be the reason a turn reports an error.
	 */
	private async disposeSandbox(): Promise<void> {
		const sandboxId = this.getMeta('sandboxId');
		if (!sandboxId) return;
		this.ctx.storage.sql.exec("DELETE FROM meta WHERE key = 'sandboxId'");
		const sandbox = createSandbox(this.env, {
			sessionId: this.getMeta('sessionId') ?? 'default',
			sandboxId,
			onSandboxCreated: () => {},
		});
		await sandbox?.dispose().catch(() => {});
	}

	async rename(title: string): Promise<SessionSummary> {
		this.setMeta('title', title);
		return this.summary();
	}

	/** Replayable conversation for the UI. */
	async transcript(): Promise<TranscriptMessage[]> {
		return this.ctx.storage.sql
			.exec<TranscriptRow>('SELECT * FROM transcript ORDER BY id')
			.toArray()
			.map((row) => ({
				id: row.id,
				role: row.role as TranscriptMessage['role'],
				text: row.text,
				createdAt: row.created_at,
				tools: row.tools ? (JSON.parse(row.tools) as ToolRecord[]) : undefined,
				segments: row.segments
					? (JSON.parse(row.segments) as TurnSegment[])
					: undefined,
				trigger: row.trigger ?? undefined,
			}));
	}

	// ------------------------------------------------------------ time travel

	/**
	 * Turn a transcript message into a point this session can be taken back to.
	 *
	 * Two tables record the same conversation: `transcript` for the UI and
	 * `messages` for the model. Their ids have nothing to do with each other, so
	 * the boundary is found by counting user messages — every turn appends
	 * exactly one to each, which makes the nth user message the same event in
	 * both.
	 */
	private forkPoint(messageId: number): ForkPoint | null {
		const [target] = this.ctx.storage.sql
			.exec<{ role: string; created_at: number }>(
				'SELECT role, created_at FROM transcript WHERE id = ?1',
				messageId,
			)
			.toArray();

		const [preceding] = this.ctx.storage.sql
			.exec<{ count: number }>(
				"SELECT COUNT(*) AS count FROM transcript WHERE role = 'user' AND id < ?1",
				messageId,
			)
			.toArray();

		return resolveForkPoint({
			target: target ? { role: target.role, createdAt: target.created_at } : undefined,
			precedingUserMessages: preceding?.count ?? 0,
			// Filtered in JS rather than SQL: what separates a typed message from a
			// tool result is the shape of its JSON, which SQL cannot see.
			contextUserIds: this.ctx.storage.sql
				.exec<{ id: number; content: string }>(
					"SELECT id, content FROM messages WHERE role = 'user' ORDER BY id",
				)
				.toArray()
				.filter((row) => isUserTurn(row.content))
				.map((row) => row.id),
		});
	}

	/**
	 * Take the session back to just before a message, workspace included.
	 *
	 * Both halves matter. Dropping the conversation alone would leave the files
	 * the agent wrote in the turns being undone, and the next turn would be
	 * reasoning about a workspace its own history no longer explains.
	 *
	 * The message itself is returned rather than kept, so the browser can put it
	 * back in the composer — the usual reason to rewind is to ask differently.
	 */
	async rewindTo(messageId: number): Promise<{
		message: string;
		restored: string[];
		removed: string[];
	} | null> {
		if (this.running) return null;

		const point = this.forkPoint(messageId);
		if (!point) return null;

		const [row] = this.ctx.storage.sql
			.exec<{ text: string }>('SELECT text FROM transcript WHERE id = ?1', messageId)
			.toArray();

		const { restored, removed } = await this.workspaceStub().rewindTo(point.timestamp);

		this.ctx.storage.sql.exec('DELETE FROM transcript WHERE id >= ?1', messageId);
		this.ctx.storage.sql.exec('DELETE FROM messages WHERE id >= ?1', point.contextCutoff);

		// On the sandbox runtime the files the agent actually reads live in a
		// container, which this rewind did not touch — and a container with
		// content in it is never re-hydrated. Dropping it means the next turn
		// boots a fresh one from the workspace as it now stands, which costs a
		// couple of seconds and avoids an agent working against files its own
		// history no longer explains.
		await this.disposeSandbox();

		// Both describe work that no longer exists in this conversation.
		this.setMeta('plan', '[]');
		this.setMeta('proposals', '[]');
		this.setMeta('changedPaths', JSON.stringify(await this.changedPathsAfterRewind(removed)));
		this.setMeta('updatedAt', String(Date.now()));

		return { message: row?.text ?? '', restored, removed };
	}

	/** Files that were only ever touched by undone turns are no longer changes. */
	private async changedPathsAfterRewind(removed: string[]): Promise<string[]> {
		const gone = new Set(removed);
		const changed = await this.changedPaths();
		return changed.filter((path) => !gone.has(path));
	}

	/**
	 * Everything a new session needs to carry on from a point in this one.
	 *
	 * Forking is cheap here for the same reason rewinding is: the conversation
	 * and the workspace are both rows, so branching is a pair of queries rather
	 * than a copy of a machine.
	 */
	async forkFrom(messageId: number): Promise<ForkSeed | null> {
		const point = this.forkPoint(messageId);
		if (!point) return null;

		const messages = this.ctx.storage.sql
			.exec<{ role: string; content: string; created_at: number }>(
				'SELECT role, content, created_at FROM messages WHERE id < ?1 ORDER BY id',
				point.contextCutoff,
			)
			.toArray();

		const transcript = this.ctx.storage.sql
			.exec<{
				role: string;
				text: string;
				tools: string | null;
				segments: string | null;
				trigger: string | null;
				created_at: number;
			}>(
				'SELECT role, text, tools, segments, trigger, created_at FROM transcript WHERE id < ?1 ORDER BY id',
				messageId,
			)
			.toArray();

		return {
			title: `${this.getMeta('title') ?? 'Untitled session'} (fork)`,
			model: this.model(),
			effort: this.effort(),
			runtime: this.runtime(),
			messages,
			transcript,
			files: await this.workspaceStub().snapshotAt(point.timestamp),
		};
	}

	/**
	 * Fill a brand-new session with a fork of another one.
	 *
	 * Refuses on a session that already has a conversation: this is only ever
	 * called on an object created moments earlier, and quietly merging two
	 * histories would produce a transcript that never happened.
	 */
	async seedFrom(seed: ForkSeed): Promise<SessionSummary> {
		const [existing] = this.ctx.storage.sql
			.exec<{ count: number }>('SELECT COUNT(*) AS count FROM transcript')
			.toArray();
		if ((existing?.count ?? 0) > 0) throw new Error('This session already has a conversation.');

		this.setMeta('title', seed.title);
		this.setMeta('model', seed.model);
		this.setMeta('effort', seed.effort);
		this.setMeta('runtime', seed.runtime);

		for (const message of seed.messages) {
			this.ctx.storage.sql.exec(
				'INSERT INTO messages (role, content, created_at) VALUES (?1, ?2, ?3)',
				message.role,
				message.content,
				message.created_at,
			);
		}

		for (const row of seed.transcript) {
			this.ctx.storage.sql.exec(
				'INSERT INTO transcript (role, text, tools, segments, trigger, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)',
				row.role,
				row.text,
				row.tools,
				row.segments,
				row.trigger,
				row.created_at,
			);
		}

		if (seed.files.length > 0) {
			await this.workspaceStub().writeMany(seed.files, 'forked');
		}

		this.setMeta('updatedAt', String(Date.now()));
		return this.summary();
	}

	/** Clear the conversation. The workspace, memory, and skills are untouched. */
	async clearHistory(): Promise<void> {
		this.ctx.storage.sql.exec('DELETE FROM messages');
		this.ctx.storage.sql.exec('DELETE FROM transcript');
		this.setMeta('proposals', '[]');
		this.setMeta('plan', '[]');
		this.setMeta('updatedAt', String(Date.now()));
	}

	// -------------------------------------------------------------- the turn

	/**
	 * `POST /run` with `{ "message": "..." }` returns an SSE stream of AgentEvents.
	 */
	override async fetch(request: Request): Promise<Response> {
		const url = new URL(request.url);
		if (request.method === 'POST' && url.pathname === '/shell') {
			return this.openShell(request);
		}
		if (request.method === 'GET' && url.pathname === '/attach') {
			return this.attach();
		}
		if (request.method !== 'POST' || url.pathname !== '/run') {
			return new Response('Not found', { status: 404 });
		}
		if (this.running) {
			return Response.json({ error: 'A turn is already running in this session.' }, { status: 409 });
		}
		if (!this.env.ANTHROPIC_API_KEY) {
			return Response.json(
				{ error: 'ANTHROPIC_API_KEY is not configured on the Worker.' },
				{ status: 500 },
			);
		}

		// Demo cap. Without one, a public link is an open tap on someone's key.
		const limit = this.turnLimit();
		const used = Number(this.getMeta('turnsUsed') ?? 0);
		if (limit !== null && used >= limit) {
			return Response.json(
				{
					error: `This demo session has reached its limit of ${limit} turns. Start a new session to keep going.`,
				},
				{ status: 429 },
			);
		}

		const body = (await request.json()) as { message?: unknown };
		const userMessage = typeof body.message === 'string' ? body.message.trim() : '';
		if (!userMessage) {
			return Response.json({ error: '"message" must be a non-empty string.' }, { status: 400 });
		}

		this.running = true;
		this.stopRequested = false;
		this.turnEvents = [];
		const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
		this.ctx.waitUntil(this.streamTurn(userMessage, writable));

		return new Response(readable, {
			headers: {
				'Content-Type': 'text/event-stream; charset=utf-8',
				'Cache-Control': 'no-cache, no-transform',
				Connection: 'keep-alive',
			},
		});
	}

	// ---------------------------------------------------- the user's container

	/**
	 * What the session's container is doing right now.
	 *
	 * Read from the container rather than from storage. A process list is only
	 * true of the machine running it, and a cached copy would confidently
	 * describe servers that died with a container an hour ago.
	 *
	 * `running: false` with no work done is the common case and costs nothing:
	 * absent a stored `sandboxId` there is no container, so there is nothing to
	 * ask and no provider to wake by asking.
	 */
	/**
	 * Keep an event for replay, and hand it to anyone watching.
	 */
	private record(event: AgentEvent): void {
		recordForReplay(this.turnEvents, event);

		for (const watcher of this.watchers) {
			try {
				watcher(event);
			} catch {
				// A dead connection must not take the turn down with it.
			}
		}
	}

	/**
	 * Attach a second connection to the turn already running.
	 *
	 * Replays what has happened, then follows along. This is what makes a reload
	 * survivable: the turn never depended on the browser being there, but until
	 * now there was no way back to it.
	 */
	private attach(): Response {
		const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
		const writer = writable.getWriter();
		const encoder = new TextEncoder();

		// Declared up front so both `send` and `watcher` can unsubscribe it.
		const watcher = (event: AgentEvent) => {
			send(event);
			// The turn is over, so there is nothing left to follow.
			if (event.type === 'turn_end' || event.type === 'error') detach();
		};

		const detach = () => {
			this.watchers.delete(watcher);
			void flushing.then(() => writer.close().catch(() => {}));
		};

		let flushing: Promise<void> = Promise.resolve();
		const send = (event: AgentEvent) => {
			flushing = flushing
				.then(async () => {
					await writer.write(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
				})
				// A browser can close a tab mid-turn. Without this the failed write
				// poisons the chain and the watcher keeps being handed events for
				// the rest of the turn, failing every time.
				.catch(() => {
					this.watchers.delete(watcher);
				});
		};

		if (this.running) {
			// Subscribed before the snapshot is sent, so nothing that arrives in
			// between is lost. Both go through the same ordered queue, so the
			// replay still reaches the browser ahead of the live events.
			this.watchers.add(watcher);
			for (const event of [...this.turnEvents]) send(event);
		} else {
			// Nothing to follow. Replaying anyway would leave the browser waiting
			// for an end event that already happened.
			detach();
		}

		return new Response(readable, {
			headers: {
				'Content-Type': 'text/event-stream; charset=utf-8',
				'Cache-Control': 'no-cache, no-transform',
				Connection: 'keep-alive',
			},
		});
	}

	/**
	 * Ask the running turn to stop at its next safe point.
	 *
	 * Nothing is torn down here. The turn ends itself, which is what keeps the
	 * partial work: the transcript is written, the usage is reported, and the
	 * files the agent already changed stay changed. A tool already executing is
	 * left to finish rather than killed halfway through a write.
	 */
	async requestStop(): Promise<{ stopping: boolean }> {
		if (!this.running) return { stopping: false };
		this.stopRequested = true;
		return { stopping: true };
	}

	async sandboxStatus(): Promise<SandboxStatus> {
		const sandboxId = this.getMeta('sandboxId');
		const persistent = keepsSandboxWarm(this.runtime());

		if (!sandboxId) {
			return { running: false, persistent, startedAt: null, processes: [], ports: [] };
		}

		const startedAt = Number(this.getMeta('sandboxStartedAt') ?? 0) || null;
		const sandbox = createSandbox(this.env, {
			sessionId: this.getMeta('sessionId') ?? 'default',
			sandboxId,
			keepWarm: persistent,
		});
		if (!sandbox) return { running: false, persistent, startedAt, processes: [], ports: [] };

		try {
			const [processes, listening] = await Promise.all([
				listProcesses(sandbox, null),
				// A port scan is the only way to see a server the user started from
				// the shell, and it must not take the whole status down with it.
				listListeningPorts(sandbox).catch(() => []),
			]);

			// A managed process carries a name, so its row can also stop it.
			const named = new Map(
				processes.filter((p) => p.running && p.port !== null).map((p) => [p.port as number, p.name]),
			);
			const ports = listening.map((entry) => ({ ...entry, name: named.get(entry.port) ?? null }));

			return { running: true, persistent, startedAt, processes, ports };
		} catch {
			// The provider reaped it, or it never came back. Either way the id is
			// stale, and keeping it would make every later call fail the same way.
			this.ctx.storage.sql.exec("DELETE FROM meta WHERE key = 'sandboxId'");
			return { running: false, persistent, startedAt: null, processes: [], ports: [] };
		}
	}

	/**
	 * Destroy the container now, without changing the runtime.
	 *
	 * The point of an always-on container is that it survives; the cost of one
	 * is that it survives. This is the release valve — stop paying without
	 * losing the session, which stays exactly where it was because the files and
	 * the conversation were never in the container to begin with.
	 */
	async stopSandbox(): Promise<{ stopped: boolean }> {
		const sandboxId = this.getMeta('sandboxId');
		if (!sandboxId) return { stopped: false };

		const sandbox = createSandbox(this.env, {
			sessionId: this.getMeta('sessionId') ?? 'default',
			sandboxId,
			keepWarm: false,
		});
		await sandbox?.dispose().catch(() => {});
		this.ctx.storage.sql.exec("DELETE FROM meta WHERE key IN ('sandboxId', 'sandboxStartedAt')");
		// The preview pointed into the container that just went away.
		this.ctx.storage.sql.exec("DELETE FROM meta WHERE key = 'preview'");
		return { stopped: true };
	}

	/** Stop one background process, leaving the container up. */
	async stopSandboxProcess(name: string): Promise<{ stopped: boolean }> {
		const sandboxId = this.getMeta('sandboxId');
		if (!sandboxId) return { stopped: false };

		const sandbox = createSandbox(this.env, {
			sessionId: this.getMeta('sessionId') ?? 'default',
			sandboxId,
			keepWarm: keepsSandboxWarm(this.runtime()),
		});
		if (!sandbox) return { stopped: false };
		return { stopped: await stopProcess(sandbox, null, name).catch(() => false) };
	}

	/**
	 * A fresh public link for a port inside the container.
	 *
	 * Per port rather than one per session: an app is usually a frontend and an
	 * API, and being able to see only one of them is the wrong half as often as
	 * not. Links are signed and expire, so this also serves as the refresh.
	 */
	async sandboxPreview(port: number): Promise<SessionPreview | null> {
		const sandboxId = this.getMeta('sandboxId');
		if (!sandboxId) return null;

		const sandbox = createSandbox(this.env, {
			sessionId: this.getMeta('sessionId') ?? 'default',
			sandboxId,
			keepWarm: keepsSandboxWarm(this.runtime()),
		});
		if (!sandbox?.previewUrl) return null;

		const url = await sandbox.previewUrl(port, PREVIEW_TTL_MS / 1000).catch(() => null);
		if (!url) return null;

		const preview: SessionPreview = { port, url, expiresAt: Date.now() + PREVIEW_TTL_MS };
		// Tagged with its container so a later read can tell it is stale.
		this.setMeta('preview', JSON.stringify({ ...preview, sandboxId }));
		return preview;
	}

	/** The desktop's state, plus a signed URL when it is serving. */
	async desktop(): Promise<DesktopStatus & { url: string | null }> {
		const sandbox = this.containerSandbox();
		if (!sandbox) return { running: false, ready: false, port: DESKTOP_PORT, url: null };

		const status = await desktopStatus(sandbox).catch(() => null);
		if (!status?.ready) return { running: false, ready: false, port: DESKTOP_PORT, url: null };

		return { ...status, url: await this.desktopUrl(sandbox) };
	}

	async startDesktop(): Promise<DesktopStatus & { url: string | null }> {
		const sandbox = this.requireContainer();
		const status = await startDesktop(sandbox);
		return { ...status, url: await this.desktopUrl(sandbox) };
	}

	async stopDesktop(): Promise<{ stopped: true }> {
		const sandbox = this.containerSandbox();
		if (sandbox) await stopDesktop(sandbox);
		return { stopped: true };
	}

	async openOnDesktop(url: string): Promise<void> {
		await openOnDesktop(this.requireContainer(), url);
	}

	private async desktopUrl(sandbox: SandboxProvider): Promise<string | null> {
		if (!sandbox.previewUrl) return null;
		return sandbox.previewUrl(DESKTOP_PORT, PREVIEW_TTL_MS / 1000).catch(() => null);
	}

	/** A provider for the existing container, or null when there is none. */
	private containerSandbox(): SandboxProvider | null {
		if (!this.getMeta('sandboxId')) return null;
		return createSandbox(this.env, {
			sessionId: this.getMeta('sessionId') ?? 'default',
			sandboxId: this.getMeta('sandboxId') ?? undefined,
			keepWarm: keepsSandboxWarm(this.runtime()),
		});
	}

	/** Same, but creates the container and insists on the right runtime. */
	private requireContainer(): SandboxProvider {
		if (!keepsSandboxWarm(this.runtime())) {
			throw new Error(
				'This needs a container that survives between actions. Switch this session to "Always on".',
			);
		}

		const sandbox = createSandbox(this.env, {
			sessionId: this.getMeta('sessionId') ?? 'default',
			sandboxId: this.getMeta('sandboxId') ?? undefined,
			keepWarm: true,
			onSandboxCreated: (id) => {
				this.setMeta('sandboxId', id);
				this.setMeta('sandboxStartedAt', String(Date.now()));
			},
		});
		if (!sandbox) throw new Error('No sandbox provider is configured on this deployment.');
		return sandbox;
	}

	/** Drive the container's browser. Needs a container, so sandbox runtime only. */
	async browser(action: BrowserAction): Promise<BrowserView> {
		return runBrowserAction(this.requireContainer(), action);
	}

	// ------------------------------------------------------- the user's shell

	/**
	 * `POST /shell` with `{ "command": "..." }` — run one command in this
	 * session's container and stream its output back as SSE.
	 *
	 * Deliberately limited to the `sandbox` runtime. On `durable` the container
	 * is destroyed at the end of every turn, so each command would open a fresh
	 * empty machine: `cd` would not persist, an install would be thrown away,
	 * and nothing typed would relate to anything typed before. A shell whose
	 * state resets between lines is not a shell, so it is refused with a reason
	 * rather than offered in a form that misleads.
	 */
	private async openShell(request: Request): Promise<Response> {
		if (!keepsSandboxWarm(this.runtime())) {
			return Response.json(
				{
					error:
						'A shell needs a container that survives between commands. Switch this session to the "Always on" runtime to use one.',
					code: 'runtime_unsupported',
				},
				{ status: 409 },
			);
		}

		// One container, one command at a time. Letting a hand-typed command run
		// underneath the agent would have them writing the same files from two
		// directions, and the loser would be whichever wrote first.
		if (this.running) {
			return Response.json(
				{
					error: 'The agent is working in this session. Wait for the turn to finish.',
					code: 'turn_running',
				},
				{ status: 409 },
			);
		}

		const body = (await request.json()) as { command?: unknown };
		const command = typeof body.command === 'string' ? body.command.trim() : '';
		if (!command) {
			return Response.json({ error: '"command" must be a non-empty string.' }, { status: 400 });
		}

		const sandbox = createSandbox(this.env, {
			sessionId: this.getMeta('sessionId') ?? 'default',
			sandboxId: this.getMeta('sandboxId') ?? undefined,
			keepWarm: true,
			onSandboxCreated: (id) => {
				this.setMeta('sandboxId', id);
				this.setMeta('sandboxStartedAt', String(Date.now()));
			},
		});
		if (!sandbox) {
			return Response.json(
				{
					error: 'No sandbox provider is configured on this deployment.',
					code: 'no_sandbox',
				},
				{ status: 409 },
			);
		}

		const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
		this.ctx.waitUntil(this.streamShell(sandbox, command, writable));

		return new Response(readable, {
			headers: {
				'Content-Type': 'text/event-stream; charset=utf-8',
				'Cache-Control': 'no-cache, no-transform',
				Connection: 'keep-alive',
			},
		});
	}

	/**
	 * Run one shell command, streaming output as it arrives.
	 *
	 * Writes back anything the command changed, through the same filter the
	 * agent's own `run_command` uses — otherwise the Files panel would quietly
	 * disagree with the container the user is typing into.
	 */
	private async streamShell(
		sandbox: SandboxProvider,
		command: string,
		writable: WritableStream<Uint8Array>,
	): Promise<void> {
		const writer = writable.getWriter();
		const encoder = new TextEncoder();

		// Serialised through one promise chain so chunks cannot interleave, the
		// same shape the turn stream uses.
		let flushing: Promise<void> = Promise.resolve();
		const send = (event: ShellEvent) => {
			flushing = flushing.then(async () => {
				await writer.write(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
			});
		};

		// Whether the provider streamed. Not every one can, and the fallback below
		// depends on knowing — emitting the buffered output unconditionally prints
		// everything twice on a provider that did stream.
		let streamed = false;

		try {
			// Same reason as a turn: the first container a session is given has
			// none of its files. `null` for the repository because the shell does
			// no checkout — hydration is skipped anyway once the container has
			// content of its own.
			await new SandboxWorkspace(sandbox, this.workspaceStub(), null)
				.hydrateFrom()
				.catch(() => 0);

			const result = await sandbox.run({
				command,
				// Empty on purpose: on this runtime the container already holds the
				// workspace, so pushing files would overwrite what the shell just did.
				files: [],
				timeoutSeconds: SHELL_TIMEOUT_SECONDS,
				onOutput: (chunk) => {
					streamed = true;
					send({ type: 'output', chunk });
				},
			});

			// Only for a provider that could not stream. Without this the command
			// would appear to have produced no output at all.
			if (!streamed) {
				if (result.stdout) send({ type: 'output', chunk: result.stdout });
				if (result.stderr) send({ type: 'output', chunk: result.stderr });
			}

			const authored = result.changedFiles.filter((file) => isAgentAuthored(file.path));
			if (authored.length > 0) {
				await this.workspaceStub().writeMany(
					authored.map((file) => ({ path: file.path, content: file.content })),
					`written by \`${command.slice(0, 40)}\``,
				);
				const changed = new Set(await this.changedPaths());
				for (const file of authored) {
					changed.add(file.path.startsWith('/') ? file.path : `/${file.path}`);
				}
				this.setMeta('changedPaths', JSON.stringify([...changed]));
			}

			send({
				type: 'exit',
				exitCode: result.exitCode,
				durationMs: result.durationMs,
				changedFiles: authored.map((file) => file.path),
			});
		} catch (error) {
			send({ type: 'error', message: describeAgentError(error) });
		} finally {
			await flushing;
			await writer.close().catch(() => {});
		}
	}

	/**
	 * Run a turn with nobody watching, for the scheduler.
	 *
	 * Same loop, same tools, same transcript — the only differences are that the
	 * events go nowhere and the message is tagged with what triggered it.
	 */
	async runHeadless(prompt: string, trigger: string): Promise<{ text: string; ok: boolean }> {
		if (this.running) return { text: 'Skipped: a turn was already running.', ok: false };
		if (!this.env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY is not configured.');

		// The interactive path checks these in the Worker route, before it ever
		// reaches this object. A scheduled run has no route and no request — the
		// alarm calls straight in — so without these two checks a background agent
		// spends past a zero balance and past the demo cap. That is precisely the
		// agent you least want running unmetered, because nobody is watching it.
		const limit = this.turnLimit();
		const used = Number(this.getMeta('turnsUsed') ?? 0);
		if (limit !== null && used >= limit) {
			return {
				text: `Skipped: this session has reached its limit of ${limit} turns.`,
				ok: false,
			};
		}

		const budget = await fetchBudget(this.env, this.userId()).catch(() => null);
		if (budget?.exhausted) {
			return {
				text: 'Skipped: the account has no credits left.',
				ok: false,
			};
		}

		this.running = true;
		this.stopRequested = false;
		this.turnEvents = [];
		try {
			const result = await this.executeTurn(prompt, trigger, () => {});
			return { text: result.text, ok: true };
		} finally {
			this.running = false;
		}
	}

	private async streamTurn(userMessage: string, writable: WritableStream<Uint8Array>): Promise<void> {
		const writer = writable.getWriter();
		const encoder = new TextEncoder();

		// Buffer events and flush them in order: writing per-delta keeps the UI
		// responsive without awaiting inside the model's stream loop.
		const pending: AgentEvent[] = [];
		let flushing: Promise<void> = Promise.resolve();

		const emit = (event: AgentEvent) => {
			pending.push(event);
			flushing = flushing.then(async () => {
				const batch = pending.splice(0, pending.length);
				for (const item of batch) {
					await writer.write(encoder.encode(`data: ${JSON.stringify(item)}\n\n`));
				}
			});
		};

		try {
			await this.executeTurn(userMessage, null, emit);
		} catch (error) {
			emit({ type: 'error', message: describeAgentError(error) });
		} finally {
			this.running = false;
			await flushing;
			await writer.close().catch(() => {});
		}
	}

	/** The shared body of both interactive and headless turns. */
	private async executeTurn(
		userMessage: string,
		trigger: string | null,
		emit: (event: AgentEvent) => void,
	) {
		const sessionId = this.getMeta('sessionId') ?? 'default';
		const model = this.model();

		// Wrapped so the object can keep the last preview link. Without this it
		// would only exist in the stream, and reopening the session would lose the
		// running app the user was looking at.
		const observe = (event: AgentEvent) => {
			this.record(event);
			if (event.type === 'preview_ready') {
				this.setMeta(
					'preview',
					JSON.stringify({
						port: event.port,
						url: event.url,
						expiresAt: Date.now() + PREVIEW_TTL_MS,
					}),
				);
			}
			emit(event);
		};

		this.appendMessage('user', userMessage);
		this.appendTranscript('user', userMessage, undefined, trigger);
		if (this.getMeta('title') === 'Untitled session') {
			this.setMeta('title', deriveTitle(userMessage));
		}

		const brain = this.brainStub();
		const repo = await this.repoContext();
		// Addressed by name, so a repository the agent has never touched simply
		// resolves to an empty object rather than needing to be created first.
		const repoBrain = repo ? this.repoBrainStub(repo.fullName) : null;

		const [memories, skills, repoMemories] = await Promise.all([
			brain.recall(),
			brain.skillCatalogue(),
			repoBrain ? repoBrain.recall(REPO_RECALL_LIMIT) : Promise.resolve([]),
		]);

		// One provider instance per turn, shared by the tools and — on the sandbox
		// runtime — by the workspace. Two instances would mean two containers.
		const sandbox = createSandbox(this.env, {
			sessionId,
			sandboxId: this.getMeta('sandboxId') ?? undefined,
			keepWarm: keepsSandboxWarm(this.runtime()),
			onSandboxCreated: (id) => {
				const startedAt = Date.now();
				this.setMeta('sandboxId', id);
				this.setMeta('sandboxStartedAt', String(startedAt));
				observe({ type: 'container', running: true, startedAt });
			},
		});

		// On the sandbox runtime the container holds the files and the object keeps
		// their history. Chosen here rather than inside the tools, which is the
		// whole point of the workspace interface.
		const durableWorkspace = this.workspaceStub();
		const filesLiveInSandbox = keepsSandboxWarm(this.runtime()) && sandbox !== null;
		const workspace =
			filesLiveInSandbox && sandbox
				? new SandboxWorkspace(sandbox, durableWorkspace, repo?.checkout ?? null)
				: durableWorkspace;

		// A container this session has not used before starts empty, but the
		// object may hold a workspace built up on the other runtime. Copy it
		// across before the agent looks, or it concludes the files are gone.
		if (workspace instanceof SandboxWorkspace) {
			await workspace.hydrateFrom().catch(() => 0);
		}

		const context: ToolContext = {
			sessionId,
			userId: this.userId(),
			// Seeded from storage so a follow-up turn can carry on from the plan
			// the previous turn left behind rather than starting blank.
			plan: this.getPlan(),
			emit: observe,
			workspace,
			filesLiveInSandbox,
			brain,
			repoBrain,
			scheduler: this.schedulerStub(),
			// Reuse this session's sandbox if one was already booted, so only the
			// first command in a session pays for startup.
			sandbox,
			proposals: [],
			// Reset per turn: a fresh turn may reuse a warm sandbox, but the safe
			// assumption after a restart is that nothing is mirrored yet.
			syncedVersions: new Map(),
			repo,
			// Carried across turns. The container from the last turn is gone, but
			// the list of what the agent changed is what rebuilds it.
			changedPaths: new Set(await this.changedPaths()),
			commands: [],
		};

		const result = await runAgentTurn({
			client: new Anthropic({ apiKey: this.env.ANTHROPIC_API_KEY }),
			model,
			effort: this.effort(),
			context,
			memories,
			repoMemories,
			skills,
			messages: this.loadContext(),
			emit: observe,
			shouldStop: () => this.stopRequested,
		});

		for (const message of result.newMessages) {
			this.appendMessage(message.role, message.content);
		}
		if (result.text || result.tools.length > 0) {
			this.appendTranscript('assistant', result.text, result.tools, trigger, result.segments);
		}

		// On the durable runtime the container goes as soon as the turn ends.
		// Booting costs ~2s; leaving one idling costs money for as long as it
		// lives, and a chat session can sit open for hours between messages.
		//
		// On the sandbox runtime it is kept deliberately — a dev server that dies
		// between turns is not a dev server. The provider's idle timeout is the
		// backstop for a session nobody comes back to.
		if (context.sandbox && !keepsSandboxWarm(this.runtime())) {
			await context.sandbox.dispose().catch(() => {});
			// Both keys: leaving the start time behind would have the object
			// claiming an uptime for a container that no longer exists.
			this.ctx.storage.sql.exec(
				"DELETE FROM meta WHERE key IN ('sandboxId', 'sandboxStartedAt')",
			);
			// After turn_end, deliberately. The browser refreshes the session as
			// the turn settles, and that read would otherwise race this disposal
			// and leave the header claiming a container is still running.
			observe({ type: 'container', running: false, startedAt: null });
		}

		// Priced per model, then summed. A routed turn runs on more than one, and
		// they bill at different rates — costing the whole turn at a single rate
		// would be wrong in whichever direction the routing went.
		let running = this.getUsage();
		for (const [ranOn, tokens] of Object.entries(result.usageByModel)) {
			running = addUsage(running, tokens, ranOn);
		}
		this.setUsage(running);
		this.setMeta('proposals', JSON.stringify(result.proposals));
		this.setMeta('plan', JSON.stringify(result.plan));
		this.setMeta('changedPaths', JSON.stringify([...context.changedPaths]));
		// Appended rather than replaced: the pull request cites every command run
		// across the task, not only the ones from the final turn. Capped so a long
		// task cannot grow this without bound.
		if (context.commands.length > 0) {
			const history = [...(await this.commands()), ...context.commands];
			this.setMeta('commands', JSON.stringify(history.slice(-50)));
		}
		this.setMeta('turnsUsed', String(Number(this.getMeta('turnsUsed') ?? 0) + 1));
		this.setMeta('updatedAt', String(Date.now()));

		// Archive the turn in MongoDB. Deliberately outside the caller's await:
		// the turn is already complete and paid for, so a slow or unreachable
		// history service must not delay the reply or fail the request.
		const summary = await this.summary();
		this.ctx.waitUntil(
			reportTurn(this.env, {
				sessionId,
				userId: this.userId(),
				prompt: userMessage,
				reply: result.text,
				tools: result.tools.map((tool) => tool.name),
				model,
				usage: {
					...result.usage,
					estimatedCostUsd: Object.entries(result.usageByModel).reduce(
						(total, [ranOn, tokens]) => total + estimateCostUsd(ranOn, tokens),
						0,
					),
				},
				trigger,
				messageCount: summary.messageCount,
			}),
		);

		return result;
	}

	/**
	 * The repository, with a usable clone URL.
	 *
	 * The token is fetched per turn rather than stored, so revoking it on GitHub
	 * takes effect on the very next turn. A failure here is not fatal: the agent
	 * simply runs without repo mode rather than the turn dying.
	 */
	private async repoContext(): Promise<RepoContext | null> {
		const stored = await this.repo();
		if (!stored) return null;

		const credentials = await fetchGitHubToken(this.env, this.userId()).catch(() => null);
		if (!credentials) return null;

		return {
			fullName: stored.fullName,
			installCommand: stored.installCommand,
			token: credentials.token,
			checkout: {
				cloneUrl: `https://x-access-token:${credentials.token}@github.com/${stored.fullName}.git`,
				branch: stored.branch,
				commitSha: stored.commitSha,
			},
		};
	}

	// --------------------------------------------------------------- private

	// Object names mirror http/stubs.ts. They must stay in step: a name is an
	// address, so a mismatch does not error — it silently opens an empty object.
	private workspaceStub(): DurableObjectStub<WorkspaceDO> {
		const sessionId = this.getMeta('sessionId') ?? 'default';
		return this.env.WORKSPACE.get(
			this.env.WORKSPACE.idFromName(`workspace:${this.userId()}:${sessionId}`),
		);
	}

	/**
	 * What the agent knows about one repository.
	 *
	 * The same class as the personal brain, addressed differently. An agent that
	 * lives in an ephemeral sandbox has to version this knowledge into a file and
	 * commit it somewhere to survive; here it is simply an object that persists.
	 */
	private repoBrainStub(fullName: string): DurableObjectStub<BrainDO> {
		return this.env.BRAIN.get(
			this.env.BRAIN.idFromName(`repo:${this.userId()}:${fullName}`),
		);
	}

	/** Memory and skills are shared across all of this user's sessions. */
	private brainStub(): DurableObjectStub<BrainDO> {
		return this.env.BRAIN.get(this.env.BRAIN.idFromName(`brain:${this.userId()}`));
	}

	private schedulerStub(): DurableObjectStub<SchedulerDO> {
		return this.env.SCHEDULER.get(this.env.SCHEDULER.idFromName(`scheduler:${this.userId()}`));
	}

	/** Rebuild the model-facing conversation from storage. */
	private loadContext(): Anthropic.MessageParam[] {
		return this.ctx.storage.sql
			.exec<MessageRow>('SELECT * FROM messages ORDER BY id')
			.toArray()
			.map((row) => ({
				role: row.role as Anthropic.MessageParam['role'],
				content: JSON.parse(row.content) as Anthropic.MessageParam['content'],
			}));
	}

	private appendMessage(role: string, content: unknown): void {
		this.ctx.storage.sql.exec(
			'INSERT INTO messages (role, content, created_at) VALUES (?1, ?2, ?3)',
			role,
			JSON.stringify(content),
			Date.now(),
		);
	}

	private appendTranscript(
		role: string,
		text: string,
		tools?: ToolRecord[],
		trigger?: string | null,
		segments?: TurnSegment[],
	): void {
		this.ctx.storage.sql.exec(
			'INSERT INTO transcript (role, text, tools, segments, trigger, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)',
			role,
			text,
			tools && tools.length > 0 ? JSON.stringify(tools) : null,
			segments && segments.length > 0 ? JSON.stringify(segments) : null,
			trigger ?? null,
			Date.now(),
		);
	}

	private turnLimit(): number | null {
		const raw = Number(this.env.DEMO_TURN_LIMIT ?? 0);
		return Number.isFinite(raw) && raw > 0 ? raw : null;
	}

	private getUsage(): SessionUsage {
		return parseJson<SessionUsage>(this.getMeta('usage'), EMPTY_USAGE);
	}

	private setUsage(usage: SessionUsage): void {
		this.setMeta('usage', JSON.stringify(usage));
	}

	/**
	 * The current checklist.
	 *
	 * Persisted like proposals so it survives a reload mid-task — a plan that
	 * vanished when you refreshed the page would be worse than no plan.
	 */
	private getPlan(): PlanStep[] {
		return parseJson<PlanStep[]>(this.getMeta('plan'), []);
	}

	private getProposals(): Proposal[] {
		return parseJson<Proposal[]>(this.getMeta('proposals'), []);
	}

	private getMeta(key: string): string | null {
		const [row] = this.ctx.storage.sql
			.exec<{ value: string }>('SELECT value FROM meta WHERE key = ?1', key)
			.toArray();
		return row?.value ?? null;
	}

	private setMeta(key: string, value: string): void {
		this.ctx.storage.sql.exec(
			'INSERT INTO meta (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = ?2',
			key,
			value,
		);
	}
}

/** First line of the opening message, trimmed, used as the session title. */
function deriveTitle(message: string): string {
	const firstLine = message.split('\n')[0].trim();
	return firstLine.length > 60 ? `${firstLine.slice(0, 57)}…` : firstLine || 'Untitled session';
}

function parseJson<T>(raw: string | null, fallback: T): T {
	if (!raw) return fallback;
	try {
		return JSON.parse(raw) as T;
	} catch {
		return fallback;
	}
}
