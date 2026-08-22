/**
 * Shared domain types.
 *
 * These are the contract between the Durable Objects, the HTTP routes, and the
 * frontend. Anything crossing an RPC or network boundary is defined here.
 */

/** A file as stored in the workspace's SQLite database. */
export interface FileRecord {
	path: string;
	size: number;
	createdAt: number;
	updatedAt: number;
	version: number;
}

/** A file plus its contents. */
export interface FileWithContent extends FileRecord {
	content: string;
}

/** One historical revision of a file. */
export interface FileRevision {
	version: number;
	size: number;
	createdAt: number;
	summary: string;
}

/** A single match produced by the `grep` tool. */
export interface GrepMatch {
	path: string;
	line: number;
	text: string;
}

/** Aggregate numbers describing a workspace, shown in the UI header. */
export interface WorkspaceStats {
	fileCount: number;
	totalBytes: number;
	revisionCount: number;
}

/** Roles we persist in a session transcript. */
export type MessageRole = 'user' | 'assistant';

/** A turn in the conversation, as replayed to the UI. */
export interface TranscriptMessage {
	id: number;
	role: MessageRole;
	/** Rendered text for the UI. */
	text: string;
	createdAt: number;
	/** Tools used during this turn, so reloaded history still shows the work. */
	tools?: ToolRecord[];
	/** Set when the turn was started by a schedule rather than by the user. */
	trigger?: string;
}

/**
 * The lightweight shape the sidebar needs. The registry stores these; the full
 * `SessionSummary` is only assembled when a session is actually opened.
 */
export interface SessionListItem {
	id: string;
	title: string;
	createdAt: number;
	updatedAt: number;
	messageCount: number;
}

/** Everything about a session, read from the session object itself. */
export interface SessionSummary {
	id: string;
	title: string;
	createdAt: number;
	updatedAt: number;
	messageCount: number;
	/** Cumulative token spend, so the cost of the session is never a surprise. */
	usage: SessionUsage;
	/** Follow-up actions offered at the end of the last turn. */
	proposals: Proposal[];
	/** The agent's checklist for the work in progress. Empty when there is none. */
	plan: PlanStep[];
	/** Turns used, against the demo cap when one is configured. */
	turnsUsed: number;
	turnLimit: number | null;
	/**
	 * Where this session's work happens: "durable" rents a container per command,
	 * "sandbox" keeps one alive between turns. Changeable per session.
	 */
	runtime: string;
	/**
	 * The last port exposed from the sandbox, so reopening the session still
	 * shows the running app instead of a link the user has to ask for again.
	 */
	preview: SessionPreview | null;
	/** Model and effort this session runs on. Changeable per session. */
	model: string;
	effort: string;
	/**
	 * Whether a turn is in flight right now. A browser that reopens the session
	 * uses this to reattach to it rather than showing an idle conversation with
	 * work quietly happening behind it.
	 */
	running: boolean;
	/**
	 * Whether a container is currently up for this session.
	 *
	 * Separate from `runtime`, which is the policy the user chose. On the
	 * on-demand runtime a container is still booted whenever a task needs one —
	 * so "which mode am I in" and "is something running right now" are two
	 * different questions, and the header was only ever answering the first.
	 */
	container: { running: boolean; startedAt: number | null };
}

export interface SessionPreview {
	port: number;
	url: string;
	/** Links are signed and time-limited, so a stale one has to be refreshed. */
	expiresAt: number;
}

export interface SessionUsage {
	inputTokens: number;
	outputTokens: number;
	cacheReadTokens: number;
	/** Estimated USD, from the configured model's published rates. */
	estimatedCostUsd: number;
}

/** Result of executing a single tool, as reported back to the model and UI. */
export interface ToolOutcome {
	ok: boolean;
	/** Text handed back to the model as the tool_result content. */
	content: string;
	/** Short human-readable line for the UI timeline. */
	summary: string;
	/**
	 * Output worth keeping for the user to read after the fact — command logs,
	 * mostly. Streamed live over SSE either way; this is what survives a reload,
	 * so it is capped where the streamed copy is not.
	 */
	output?: string;
	/**
	 * An image to hand back to the model, not just describe to it.
	 *
	 * Sent as an image block in the tool result, which is the difference between
	 * the agent being told a page looks wrong and being able to see that it does.
	 */
	image?: { mediaType: string; base64: string };
}

/**
 * A follow-up action the agent offers at the end of a turn.
 * Rendered as a button; clicking it sends `prompt` as the next message.
 */
export interface Proposal {
	title: string;
	prompt: string;
}

/**
 * One step of the agent's plan.
 *
 * The plan is rewritten wholesale on every update rather than patched
 * step-by-step. Asking a model to emit a stable id and then mutate it by that id
 * is a reliable source of drift; re-sending the whole short list is not.
 */
export interface PlanStep {
	step: string;
	status: PlanStatus;
}

export type PlanStatus = 'pending' | 'active' | 'done';

/**
 * A repository attached to a session.
 *
 * Deliberately credential-free. The clone URL is assembled at turn time from a
 * token fetched out of the main API, so revoking the token on GitHub takes
 * effect immediately instead of leaving a working credential in storage.
 */
/** A pull request this session opened, and how far its review has been read. */
export interface StoredPullRequest {
	number: number;
	url: string;
	branch: string;
	/**
	 * Timestamp of the newest comment already handled.
	 *
	 * Kept so a wake-up can ask GitHub only for what is new, and so a restart
	 * cannot make the agent answer the same review twice.
	 */
	reviewedThrough: string | null;
}

export interface StoredRepo {
	/** `owner/name`. */
	fullName: string;
	/** Branch the pull request will target. */
	branch: string;
	/** Commit the checkout is pinned to, so every turn starts from the same tree. */
	commitSha: string;
	/** Detected from the repo's manifest, e.g. `npm ci`. */
	installCommand: string;
	/** The issue this task came from, when it came from one. */
	issueNumber: number | null;
	issueTitle: string | null;
}

/**
 * One piece of a turn, in the order it happened.
 *
 * A turn is a sequence — the model says something, calls a tool, says more —
 * not a pile of text and a separate pile of tools. Storing the order is what
 * lets a reloaded transcript read like the work instead of a summary of it.
 */
export type TurnSegment =
	| { kind: 'text'; text: string }
	| { kind: 'tool'; tool: ToolRecord };

/** One tool call, persisted so replayed history shows the work, not just the reply. */
export interface ToolRecord {
	id: string;
	name: string;
	input: unknown;
	ok: boolean;
	summary: string;
	durationMs: number;
	/** Captured command output, so a reloaded turn still shows what happened. */
	output?: string;
}

/**
 * Events streamed to the browser over SSE while a turn runs.
 * The frontend renders these directly, so keep the shapes narrow and stable.
 */
export type AgentEvent =
	| { type: 'turn_start' }
	| { type: 'thinking_delta'; text: string }
	| { type: 'text_delta'; text: string }
	| { type: 'tool_call'; id: string; name: string; input: unknown }
	| {
			type: 'tool_result';
			id: string;
			name: string;
			ok: boolean;
			summary: string;
			durationMs: number;
	  }
	| { type: 'workspace_changed' }
	/** Memory or skills were written, so those panels should refresh. */
	| { type: 'brain_changed' }
	/** A schedule was created or fired. */
	| { type: 'schedule_changed' }
	| { type: 'proposals'; proposals: Proposal[] }
	/** The agent rewrote its checklist. */
	| { type: 'plan'; plan: PlanStep[] }
	/** Output from a shell command, while it is still running. */
	| { type: 'command_output'; id: string; chunk: string }
	/** Something in the sandbox is serving, and can be opened from the browser. */
	| { type: 'preview_ready'; port: number; url: string }
	/**
	 * A container came up or went away.
	 *
	 * Sent because it is billable state the user cannot otherwise see: on the
	 * on-demand runtime one is booted whenever a task needs it and destroyed when
	 * the turn ends, and neither moment is visible from the mode they chose.
	 */
	| { type: 'container'; running: boolean; startedAt: number | null }
	| { type: 'turn_end'; stopReason: string | null; usage: TurnUsage }
	| { type: 'error'; message: string };

export interface TurnUsage {
	inputTokens: number;
	outputTokens: number;
	cacheReadTokens: number;
}

/** A long-running process inside the container, as the UI sees it. */
export interface SandboxProcess {
	name: string;
	command: string;
	pid: number;
	running: boolean;
	/** The port it appears to be listening on, when one could be determined. */
	port: number | null;
}

/** What the session's container is doing right now. */
export interface SandboxStatus {
	running: boolean;
	/** Whether the runtime keeps it alive between turns. */
	persistent: boolean;
	startedAt: number | null;
	processes: SandboxProcess[];
	/** Every port in LISTEN, including servers the user started by hand. */
	ports: ListeningPortInfo[];
}

/** A port the container is serving, and what is behind it. */
export interface ListeningPortInfo {
	port: number;
	pid: number;
	command: string;
	/** True when the agent started it, so it can also be stopped by name. */
	name: string | null;
}

/**
 * One frame from the interactive shell.
 *
 * Kept separate from `AgentEvent` rather than folded into it: these come from a
 * command the *user* typed, not from a turn, and nothing in the transcript
 * should react to them.
 */
export type ShellEvent =
	| { type: 'output'; chunk: string }
	| {
			type: 'exit';
			exitCode: number;
			durationMs: number;
			/** Paths written back into the workspace, so the file tree can refresh. */
			changedFiles: string[];
	  }
	| { type: 'error'; message: string };

/**
 * A session, captured at a point in its own history.
 *
 * Enough to start a second session that continues from there: the model's
 * context, the rendered transcript, and the workspace exactly as it stood.
 */
export interface ForkSeed {
	title: string;
	model: string;
	effort: string;
	runtime: string;
	/** Raw Anthropic message params — what gets resent to the model. */
	messages: Array<{ role: string; content: string; created_at: number }>;
	/** The render-ready view of the same conversation. */
	transcript: Array<{
		role: string;
		text: string;
		tools: string | null;
		segments: string | null;
		trigger: string | null;
		created_at: number;
	}>;
	files: Array<{ path: string; content: string }>;
}
