"use client";

/**
 * What a step actually returned, shown when the row is opened.
 *
 * Three bodies, chosen by what the tool did rather than by what it is called: a
 * write is a diff, a command is a terminal, and everything else is its
 * arguments. The framing — a bordered card with a header strip — is shared, so
 * opening any two steps in a turn produces the same shape twice.
 */

import { useEffect, useRef } from "react";
import type { ToolActivity } from "@/lib/types";
import type { ToolPresentation } from "@/lib/toolPresentation";
import { ChangedFileDiff } from "@/components/github/ChangedFileDiff";

export function StepPanel({
  activity,
  presentation,
  sessionId,
}: {
  activity: ToolActivity;
  presentation: ToolPresentation;
  sessionId?: string;
}) {
  const path = writtenPath(activity);
  const showDiff = presentation.panel === "diff" && activity.status === "ok" && path && sessionId;

  return (
    <div className="mt-1.5 overflow-hidden rounded-lg border border-line bg-panel">
      <div className="flex items-center gap-2 border-b border-line bg-raised px-3 py-1.5 text-[11.5px] text-ink-faint">
        <span className="min-w-0 flex-1 truncate font-mono text-ink-soft">
          {path ?? presentation.target ?? activity.name}
        </span>
        {activity.status === "failed" ? (
          <span className="shrink-0 text-negative">failed</span>
        ) : null}
      </div>

      {showDiff ? (
        // A write is only meaningful as a change. The raw arguments would show
        // the entire new file with no indication of what moved.
        <div className="max-h-80 overflow-auto p-2">
          <ChangedFileDiff sessionId={sessionId} path={path} against="previous" />
        </div>
      ) : activity.output !== undefined ? (
        <Terminal text={activity.output} live={activity.status === "running"} />
      ) : (
        <Code text={JSON.stringify(activity.input, null, 2)} />
      )}
    </div>
  );
}

/**
 * Command output, pinned to the bottom while it is still arriving.
 *
 * The pin stops the moment the command finishes: scrolling up to read
 * something and having it yanked back is worse than not following at all.
 */
function Terminal({ text, live }: { text: string; live: boolean }) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (live) endRef.current?.scrollIntoView({ block: "end" });
  }, [text, live]);

  // A unified diff is the one output where plain text loses the meaning: the
  // +/- prefix is the entire reason to read it.
  const lines = looksLikeDiff(text) ? text.split("\n") : null;

  return (
    <div className="max-h-72 overflow-auto">
      <pre className="px-3 py-2 font-mono text-[12px] leading-[20px] text-ink-soft">
        {lines
          ? lines.map((line, index) => (
              <span key={index} className={diffLineClass(line)}>
                {line}
                {index < lines.length - 1 ? "\n" : null}
              </span>
            ))
          : text || " "}
        {live ? <span className="cursor-blink text-accent">▍</span> : null}
      </pre>
      <div ref={endRef} />
    </div>
  );
}

/** Arguments, with a gutter so a long payload stays readable. */
function Code({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="max-h-72 overflow-auto">
      <pre className="py-2 font-mono text-[12px] leading-[20px]">
        {lines.map((line, index) => (
          <div key={index} className="flex min-w-max">
            <span className="w-10 shrink-0 select-none pr-3 text-right text-ink-faint">
              {index + 1}
            </span>
            <span className="flex-1 whitespace-pre pr-4 text-ink-soft">{line || " "}</span>
          </div>
        ))}
      </pre>
    </div>
  );
}

/** The path a file-writing tool touched, or null when this is not one. */
function writtenPath(activity: ToolActivity): string | null {
  const input = activity.input as { path?: unknown; to?: unknown } | null;
  // `move_file` names its destination `to`; everything else uses `path`.
  const path = typeof input?.path === "string" ? input.path : input?.to;
  return typeof path === "string" && path ? path : null;
}

function looksLikeDiff(text: string): boolean {
  return /^diff --git |^@@ .* @@/m.test(text);
}

function diffLineClass(line: string): string {
  // Order matters: "+++" and "---" are file headers, not added or removed
  // lines, so they have to be matched before the single-character prefixes.
  if (line.startsWith("+++") || line.startsWith("---")) return "text-ink-faint";
  if (line.startsWith("@@")) return "text-info";
  if (line.startsWith("diff --git") || line.startsWith("index ")) return "text-ink-faint";
  if (line.startsWith("+")) return "text-positive";
  if (line.startsWith("-")) return "text-negative";
  return "";
}
