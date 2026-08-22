/**
 * How a tool call reads as a line of English.
 *
 * A transcript of `write_file {"path":"/a.ts","content":"…"}` is a log, not an
 * account of what happened. What a reader wants is "Edited a.ts +12 -3" — a
 * verb, the thing it acted on, and the one number that matters. This maps the
 * agent's tool vocabulary onto that shape.
 *
 * Pure on purpose: it is the part most likely to be wrong for a tool nobody
 * tested, so it is testable without rendering anything.
 */

/** Which kind of body opens underneath the row, once expanded. */
export type PanelKind =
  | "diff" // a file write, shown as the change it made
  | "terminal" // command output
  | "json" // the arguments, when there is nothing better
  | "none";

export interface ToolPresentation {
  /** Named rather than a component, so this module stays free of JSX. */
  icon: IconName;
  /** Present tense while it runs — "Reading", "Running". */
  running: string;
  /** Past tense once it is done — "Read", "Ran". */
  done: string;
  /** The thing acted on: a path, a command, a pattern. */
  target: string;
  /** Rendered in monospace, so paths and commands do not look like prose. */
  mono: boolean;
  panel: PanelKind;
  /**
   * The full, untruncated thing acted on.
   *
   * The row shows a basename; the tool's own summary tends to quote the whole
   * path. Keeping both lets the note drop what the row already said.
   */
  full: string;
}

export type IconName =
  | "eye"
  | "pencil"
  | "search"
  | "folder"
  | "terminal"
  | "browser"
  | "brain"
  | "clock"
  | "history"
  | "trash"
  | "branch"
  | "bookmark"
  | "check"
  | "spark";

/** Tools whose result is a change to a file, and so reads best as a diff. */
export const WRITE_TOOLS = new Set(["write_file", "edit_file", "move_file", "restore_file"]);

export function describeTool(name: string, input: unknown): ToolPresentation {
  const argument = (key: string): string => {
    if (!input || typeof input !== "object") return "";
    const value = (input as Record<string, unknown>)[key];
    return typeof value === "string" ? value : value === undefined ? "" : String(value);
  };

  const basename = (path: string): string => path.split("/").filter(Boolean).pop() ?? path;

  switch (name) {
    case "read_file":
      return row("eye", "Reading", "Read", basename(argument("path")), true, "json", argument("path"));
    case "list_files":
      return row("folder", "Listing", "Listed", argument("directory") || "the workspace", true, "json");
    case "glob_files":
      return row("search", "Matching", "Matched", argument("pattern"), true, "json");
    case "grep_files":
      return row("search", "Searching", "Searched", argument("pattern"), true, "json");

    case "write_file":
      return row("pencil", "Writing", "Wrote", basename(argument("path")), true, "diff", argument("path"));
    case "edit_file":
      return row("pencil", "Editing", "Edited", basename(argument("path")), true, "diff", argument("path"));
    case "move_file":
      return row(
        "pencil",
        "Moving",
        "Moved",
        `${basename(argument("from"))} → ${basename(argument("to"))}`,
        true,
        "diff",
      );
    case "restore_file":
      return row("history", "Restoring", "Restored", basename(argument("path")), true, "diff", argument("path"));
    case "delete_file":
      return row("trash", "Deleting", "Deleted", basename(argument("path")), true, "json", argument("path"));
    case "file_history":
      return row("history", "Reading history of", "History of", basename(argument("path")), true, "json");

    case "run_command":
      return row("terminal", "Running", "Ran", argument("command"), true, "terminal");
    case "start_process":
      return row("terminal", "Starting", "Started", argument("command") || argument("name"), true, "terminal");
    case "stop_process":
      return row("terminal", "Stopping", "Stopped", argument("name"), true, "terminal");
    case "read_process_output":
      return row("terminal", "Reading output of", "Output of", argument("name"), true, "terminal");
    case "list_processes":
      return row("terminal", "Listing", "Listed", "running processes", false, "json");

    case "screenshot":
      return row("browser", "Capturing", "Captured", argument("url"), true, "json");
    case "preview_url":
      return row("browser", "Opening", "Opened", `port ${argument("port")}`, false, "json");
    case "fetch_url":
      return row("browser", "Fetching", "Fetched", argument("url"), true, "json");

    case "git":
      return row("branch", "Running", "Ran", `git ${argument("command")}`, true, "terminal");
    case "github_create_issue":
      return row("branch", "Filing", "Filed", argument("title"), false, "json");

    case "remember":
      return row("brain", "Remembering", "Remembered", argument("content"), false, "json");
    case "remember_about_repo":
      return row("brain", "Noting", "Noted", argument("content"), false, "json");
    case "recall":
      return row("brain", "Recalling", "Recalled", "what it knows", false, "json");
    case "forget":
      return row("brain", "Forgetting", "Forgot", argument("id"), false, "json");
    case "correct_memory":
      return row("brain", "Correcting", "Corrected", argument("content"), false, "json");

    case "save_skill":
      return row("bookmark", "Saving", "Saved", argument("name"), false, "json");
    case "load_skill":
      return row("bookmark", "Loading", "Loaded", argument("name"), false, "json");

    case "schedule_task":
      return row("clock", "Scheduling", "Scheduled", argument("prompt") || argument("cron"), false, "json");
    case "update_plan":
      return row("check", "Planning", "Updated the plan", "", false, "none");
    case "propose_next_steps":
      return row("spark", "Proposing", "Proposed next steps", "", false, "none");

    default:
      // An unknown tool still gets a readable row rather than a blank one. New
      // tools land here until they are given a verb, so this must stay decent.
      return row("spark", "Running", "Ran", name.replace(/_/g, " "), false, "json");
  }
}

function row(
  icon: IconName,
  running: string,
  done: string,
  target: string,
  mono: boolean,
  panel: PanelKind,
  full?: string,
): ToolPresentation {
  return { icon, running, done, target, mono, panel, full: full ?? target };
}

/**
 * The short right-hand note on a row.
 *
 * The tool's own summary is the honest source — "295 bytes", "14 matches",
 * "exit 0". The problem is that it usually leads with the same verb and path
 * the row already shows, so printed raw it reads "Wrote queue.ts wrote
 * /src/queue.ts". This keeps the part that adds something and drops the echo.
 */
export function toolMeta(
  summary: string | undefined,
  presentation?: Pick<ToolPresentation, "target" | "full">,
): string | null {
  if (!summary) return null;
  let note = summary.trim();
  if (!note) return null;

  if (presentation) {
    // A detached trailing parenthetical is the detail. The leading space
    // matters: without it "1 match(es)" reduces to "es".
    const parenthetical = note.match(/\s\(([^)]+)\)\s*$/);
    if (parenthetical) return parenthetical[1];

    for (const echo of [presentation.full, presentation.target]) {
      if (echo) note = note.split(echo).join(" ");
    }
    // Whatever verb introduced the path goes with it.
    note = note.replace(/^\s*[a-z]+(?:\s+[a-z]+)?\s*$/, "").trim();
    note = note.replace(/\s{2,}/g, " ").trim();
    if (!note) return null;
  }

  // Long summaries are prose, not a count, and belong in the panel instead.
  return note.length <= 40 ? note : null;
}

/**
 * True when opening a row would only show what the row already says.
 *
 * `grep_files {"pattern":"enqueue"}` under a row reading "Searched enqueue"
 * is a chevron that promises detail and delivers an echo. Better to offer no
 * control at all than one that resolves to nothing.
 *
 * Only applies to the arguments panel — a diff and a terminal always carry
 * something the row could not.
 */
export function panelIsRedundant(input: unknown, presentation: ToolPresentation): boolean {
	if (presentation.panel !== "json") return false;
	if (!input || typeof input !== "object") return true;

	const values = Object.values(input as Record<string, unknown>);
	if (values.length === 0) return true;

	return values.every((value) => {
		if (typeof value !== "string") return false;
		// A long value is truncated on the row, so opening it does reveal
		// something even when it is technically the same string.
		if (value.length > 60) return false;
		return presentation.full.includes(value) || presentation.target.includes(value);
	});
}
