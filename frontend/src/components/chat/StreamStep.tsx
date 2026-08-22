"use client";

/**
 * One step of a turn, as a line you can read without expanding it.
 *
 * The row is the whole design: an icon, a verb, the thing acted on, and a short
 * note. Everything the tool actually returned lives behind a click, because in
 * a turn with twenty steps the detail is noise until you want one of them.
 *
 * While a step is running its verb is in the present tense and shimmering, so
 * the eye lands on the thing happening now rather than on the pile above it.
 */

import { useState } from "react";
import { classNames, formatDuration } from "@/lib/format";
import type { ToolActivity } from "@/lib/types";
import {
  describeTool,
  panelIsRedundant,
  toolMeta,
  type IconName,
} from "@/lib/toolPresentation";
import {
  AlertIcon,
  BookmarkIcon,
  BrainIcon,
  BrowserIcon,
  CheckIcon,
  ChevronIcon,
  ClockIcon,
  EyeIcon,
  FolderIcon,
  GitBranchIcon,
  HistoryIcon,
  PencilIcon,
  SearchIcon,
  SparkIcon,
  TerminalIcon,
  TrashIcon,
} from "@/components/ui/icons";
import { StepPanel } from "./StepPanel";

export function StreamStep({
  activity,
  sessionId,
}: {
  activity: ToolActivity;
  /** Enables the inline diff for a file write. */
  sessionId?: string;
}) {
  const presentation = describeTool(activity.name, activity.input);
  const running = activity.status === "running";
  const failed = activity.status === "failed";

  // A command that is still producing output opens itself: the output is the
  // point, and waiting for a click nobody knows to make hides it.
  const [expanded, setExpanded] = useState(false);
  const streamingOutput = running && Boolean(activity.output);

  // Some steps have nothing behind them worth a click. Those rows are plain
  // text: no chevron, no cursor, nothing to discover.
  const expandable =
    presentation.panel !== "none" &&
    !(activity.output === undefined && panelIsRedundant(activity.input, presentation));
  const open = (expanded || streamingOutput) && expandable;

  const meta = toolMeta(activity.summary, presentation);

  return (
    <section className="animate-in">
      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={open}
        disabled={!expandable}
        className="group flex w-full items-center gap-2 py-0.5 text-left text-[13.5px] text-ink-faint transition-colors hover:text-ink-soft disabled:cursor-default"
      >
        <span className="grid h-4 w-4 shrink-0 place-items-center text-ink-faint">
          {running ? (
            <Spinner />
          ) : failed ? (
            <AlertIcon className="h-3.5 w-3.5 text-negative" />
          ) : (
            <StepIcon name={presentation.icon} />
          )}
        </span>

        <span className={classNames("shrink-0", running && "shimmer-text")}>
          {running ? presentation.running : failed ? "Failed" : presentation.done}
        </span>

        {presentation.target ? (
          <span
            className={classNames(
              "min-w-0 truncate text-ink-soft underline decoration-line-strong underline-offset-[3px]",
              presentation.mono && "font-mono text-[12.5px]",
            )}
            title={presentation.target}
          >
            {presentation.target}
          </span>
        ) : null}

        {meta ? (
          <span className="shrink-0 font-mono text-[11.5px] text-ink-faint">{meta}</span>
        ) : null}

        {activity.durationMs !== undefined && activity.durationMs >= 1000 ? (
          <span className="shrink-0 font-mono text-[11px] text-ink-faint">
            {formatDuration(activity.durationMs)}
          </span>
        ) : null}

        {/* Only ever visible on hover or when open, so a settled transcript is
            a column of sentences rather than a column of controls. */}
        {expandable ? (
          <ChevronIcon
            className={classNames(
              "ml-auto h-3.5 w-3.5 shrink-0 text-ink-faint opacity-0 transition-all group-hover:opacity-100",
              open && "rotate-90 opacity-100",
            )}
          />
        ) : null}
      </button>

      {open ? (
        <StepPanel activity={activity} presentation={presentation} sessionId={sessionId} />
      ) : null}
    </section>
  );
}

function StepIcon({ name }: { name: IconName }) {
  const className = "h-3.5 w-3.5";
  switch (name) {
    case "eye":
      return <EyeIcon className={className} />;
    case "pencil":
      return <PencilIcon className={className} />;
    case "search":
      return <SearchIcon className={className} />;
    case "folder":
      return <FolderIcon className={className} />;
    case "terminal":
      return <TerminalIcon className={className} />;
    case "browser":
      return <BrowserIcon className={className} />;
    case "brain":
      return <BrainIcon className={className} />;
    case "clock":
      return <ClockIcon className={className} />;
    case "history":
      return <HistoryIcon className={className} />;
    case "trash":
      return <TrashIcon className={className} />;
    case "branch":
      return <GitBranchIcon className={className} />;
    case "bookmark":
      return <BookmarkIcon className={className} />;
    case "check":
      return <CheckIcon className={className} />;
    default:
      return <SparkIcon className={className} />;
  }
}

/** A ring rather than dots: it reads as "in progress" at 12px, where dots do not. */
function Spinner() {
  return <span className="step-spinner" />;
}
