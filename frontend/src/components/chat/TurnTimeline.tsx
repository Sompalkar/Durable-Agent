"use client";

/**
 * A turn rendered in the order it happened.
 *
 * The model rarely does everything at once: it says what it is about to do,
 * does it, looks at the result, then says what is next. Showing all the tools
 * in one block and all the prose in another throws that sequence away — the
 * reasoning stops lining up with the work it explains.
 *
 * The layout of a turn now lives in `WorkLog`, which also decides what folds
 * away once the turn is finished. This stays as the name the rest of the app
 * already calls.
 */

import type { TurnSegment } from "@/lib/useAgentStream";
import { WorkLog } from "./WorkLog";

export function TurnTimeline({
  segments,
  sessionId,
  streaming = false,
  durationMs,
}: {
  segments: TurnSegment[];
  /** Passed down so a file-write step can show its diff inline. */
  sessionId: string;
  streaming?: boolean;
  /** Wall time of the finished turn, when it is known. */
  durationMs?: number;
}) {
  return (
    <WorkLog
      segments={segments}
      sessionId={sessionId}
      streaming={streaming}
      durationMs={durationMs}
    />
  );
}
