"use client";

/**
 * A turn, rendered as the work followed by the answer.
 *
 * The steps stay on screen, during the turn and after it. Folding them away by
 * default made a turn that took four minutes and thirteen steps look like it
 * had done nothing, which is exactly backwards: the work is the thing worth
 * seeing. The header collapses it for anyone rereading a long conversation, and
 * says how long and how many steps either way.
 *
 * Trailing prose stays outside the fold: the model's closing summary is the
 * answer to the question, not part of the work.
 */

import { useState } from "react";
import { classNames } from "@/lib/format";
import type { TurnSegment } from "@/lib/useAgentStream";
import { ChevronIcon } from "@/components/ui/icons";
import { MessageBody } from "./Message";
import { StreamStep } from "./StreamStep";

export function WorkLog({
  segments,
  sessionId,
  streaming = false,
  /** Wall time of the finished turn, when it is known. */
  durationMs,
}: {
  segments: TurnSegment[];
  sessionId: string;
  streaming?: boolean;
  durationMs?: number;
}) {
  // The closing prose is the reply. Everything before it is how it was reached.
  const split = lastWorkIndex(segments);
  const work = segments.slice(0, split + 1);
  const answer = segments.slice(split + 1);

  const hasWork = work.some((segment) => segment.kind === "tool");
  const steps = work.filter((segment) => segment.kind === "tool").length;

  // Open by default. Hiding the work makes a turn that took four minutes and
  // thirteen steps look like it did nothing — and the work is the part worth
  // seeing here. Collapsing stays available for anyone rereading a long
  // conversation, which is the case that actually wants the quiet version.
  const [open, setOpen] = useState(true);
  const showWork = streaming || open;

  return (
    <div className="space-y-2.5">
      {hasWork ? (
        <>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            disabled={streaming}
            aria-expanded={showWork}
            className="group flex items-center gap-1.5 text-[13.5px] text-ink-faint transition-colors hover:text-ink-soft disabled:cursor-default"
          >
            {streaming ? (
              <span className="shimmer-text">Working</span>
            ) : (
              // The step count carries the weight of the turn when the steps
              // themselves are hidden, so a collapsed turn still says how much
              // happened rather than only how long it took.
              <span>{describeWork(durationMs, steps)}</span>
            )}
            {!streaming ? (
              <ChevronIcon
                className={classNames("h-3.5 w-3.5 transition-transform", showWork && "rotate-90")}
              />
            ) : null}
          </button>
          {showWork ? <div className="h-px bg-line" /> : null}
        </>
      ) : null}

      {showWork ? <Segments segments={work} sessionId={sessionId} streaming={streaming} /> : null}

      {answer.length > 0 ? (
        <div className={classNames(hasWork && showWork && "pt-1")}>
          <Segments segments={answer} sessionId={sessionId} streaming={streaming} />
        </div>
      ) : null}
    </div>
  );
}

function Segments({
  segments,
  sessionId,
  streaming,
}: {
  segments: TurnSegment[];
  sessionId: string;
  streaming: boolean;
}) {
  return (
    <div className="space-y-2">
      {segments.map((segment, index) => {
        if (segment.kind === "tool") {
          return (
            <StreamStep key={segment.activity.id} activity={segment.activity} sessionId={sessionId} />
          );
        }

        // The caret belongs only on the very last run of text while the turn is
        // live, so earlier prose does not each sprout its own cursor.
        const isLastText =
          streaming && !segments.slice(index + 1).some((later) => later.kind === "text");

        return (
          <div key={`text-${index}`} className="max-w-[92%]">
            <MessageBody text={segment.text} streaming={isLastText} />
          </div>
        );
      })}
    </div>
  );
}

/**
 * Index of the last segment that counts as work.
 *
 * Everything after the final tool call is the model explaining what it did, and
 * that is the part worth leaving on screen.
 */
function lastWorkIndex(segments: TurnSegment[]): number {
  for (let index = segments.length - 1; index >= 0; index--) {
    if (segments[index].kind === "tool") return index;
  }
  return -1;
}

function describeWork(durationMs: number | undefined, steps: number): string {
  const span = durationMs ? `Worked for ${describeSpan(durationMs)}` : "Worked";
  return `${span} · ${steps} step${steps === 1 ? "" : "s"}`;
}

function describeSpan(ms: number): string {
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`;
}
