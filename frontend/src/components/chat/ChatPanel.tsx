"use client";

/**
 * The conversation column: history, the turn currently streaming, the agent's
 * proposed next steps, and the composer. Purely presentational — all state is
 * owned by `SessionView`.
 */

import { useEffect, useRef } from "react";
import type { AgentStream } from "@/lib/useAgentStream";
import {
  toolRecordToActivity,
  type PlanStep,
  type Proposal,
  type TranscriptMessage,
} from "@/lib/types";
import { EmptyState, ErrorBanner } from "@/components/ui/Feedback";
import { ClockIcon, SparkIcon } from "@/components/ui/icons";
import { UserMessage } from "./Message";
import { Composer } from "./Composer";
import { PlanStrip } from "./PlanStrip";
import { Proposals } from "./Proposals";
import { TurnTimeline } from "./TurnTimeline";
import { ThinkingPanel } from "./ThinkingPanel";

const SUGGESTIONS = [
  "Remember that I prefer TypeScript with strict mode, then tell me what you know about me.",
  "Create a small TypeScript module at /src/queue.ts with tests alongside it.",
  "Schedule yourself to summarise this workspace every hour, then run it now.",
];

export function ChatPanel({
  sessionId,
  messages,
  stream,
  proposals,
  plan,
  onSend,
  onRewind,
  onFork,
  draft,
  composerControls,
}: {
  sessionId: string;
  /** Text to load into the composer for editing rather than sending. */
  draft?: { key: number; text: string };
  messages: TranscriptMessage[];
  stream: AgentStream;
  proposals: Proposal[];
  plan: PlanStep[];
  onSend: (message: string) => void;
  /** Take the session back to just before one of the user's messages. */
  onRewind: (messageId: number) => void;
  /** Branch a new session off one of the user's messages. */
  onFork: (messageId: number) => void;
  /** Model and effort, shown on the composer's own toolbar row. */
  composerControls?: React.ReactNode;
}) {
  const bottomRef = useRef<HTMLDivElement>(null);

  // Follow the conversation as it grows and as tokens arrive.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, stream.assistantText, stream.activities.length]);

  const isEmpty = messages.length === 0 && !stream.streaming;

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-canvas">
      <div className="flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto max-w-3xl space-y-5 px-3 py-6 sm:px-4 sm:py-8">
          {isEmpty ? (
            <EmptyState
              icon={<SparkIcon className="h-6 w-6" />}
              title="This agent has no machine"
              description="Its files, its memory, its skills, and its schedule are all rows in Durable Object SQLite. Nothing boots, nothing idles, and everything is still here tomorrow."
              action={
                <div className="grid gap-2 pt-2 sm:grid-cols-3">
                  {SUGGESTIONS.map((suggestion) => (
                    <button
                      type="button"
                      key={suggestion}
                      onClick={() => onSend(suggestion)}
                      className="rounded-xl border border-line bg-panel px-3.5 py-3 text-left text-[13px] leading-relaxed text-ink-soft shadow-soft transition-colors hover:border-line-strong hover:bg-hover hover:text-ink"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              }
            />
          ) : null}

          {messages.map((message, position) =>
            message.role === "user" ? (
              <div key={message.id} className="space-y-1">
                {message.trigger ? <TriggerBadge label={message.trigger} /> : null}
                <UserMessage
                  text={message.text}
                  // Both rewrite the conversation from this point, which is not
                  // something to offer while a turn is still adding to it.
                  onRewind={stream.streaming ? undefined : () => onRewind(message.id)}
                  onFork={stream.streaming ? undefined : () => onFork(message.id)}
                />
              </div>
            ) : message.segments && message.segments.length > 0 ? (
              // Saved with ordering — render the real sequence.
              <div key={message.id} className="animate-in space-y-2">
                <TurnTimeline
                  sessionId={sessionId}
                  // Wall time of the turn, taken from the two rows that bracket
                  // it. Summing the tool durations would undercount by the time
                  // the model spent thinking, which is most of it.
                  durationMs={turnDuration(messages, position)}
                  segments={message.segments.map((segment) =>
                    segment.kind === "tool"
                      ? {
                          kind: "tool" as const,
                          activity: toolRecordToActivity(segment.tool),
                        }
                      : segment,
                  )}
                />
              </div>
            ) : (
              // Older turns kept only text and a flat tool list, which is the
              // shape this produced anyway: every tool, then the reply. Read
              // back as segments so they fold and render like every other turn.
              <div key={message.id} className="animate-in">
                <TurnTimeline
                  sessionId={sessionId}
                  durationMs={turnDuration(messages, position)}
                  segments={[
                    ...(message.tools ?? []).map((tool) => ({
                      kind: "tool" as const,
                      activity: toolRecordToActivity(tool),
                    })),
                    ...(message.text ? [{ kind: "text" as const, text: message.text }] : []),
                  ]}
                />
              </div>
            ),
          )}

          {/*
            The live turn. It clears itself once `turn_end` moves the reply into
            the transcript above, so nothing is rendered twice — but it stays put
            after an error, where there is no transcript entry to fall back on.
          */}
          {stream.streaming ||
          stream.activities.length > 0 ||
          stream.assistantText ? (
            <div className="animate-in space-y-2">
              <ThinkingPanel text={stream.thinkingText} />
              <TurnTimeline
                sessionId={sessionId}
                segments={stream.segments}
                streaming={stream.streaming}
              />
            </div>
          ) : null}

          {stream.error ? (
            <ErrorBanner message={stream.error} onDismiss={stream.dismissError} />
          ) : null}

          {!stream.streaming ? (
            <Proposals
              proposals={proposals}
              disabled={stream.streaming}
              onPick={onSend}
            />
          ) : null}

          <div ref={bottomRef} />
        </div>
      </div>

      <PlanStrip plan={plan} streaming={stream.streaming} />

      {/* Remounted whenever a new draft arrives — that is what loads the text,
          and it means picking the same issue twice still refills a cleared box. */}
      <Composer
        key={draft?.key ?? "empty"}
        initialValue={draft?.text}
        streaming={stream.streaming}
        stopping={stream.stopping}
        onSend={onSend}
        onStop={() => void stream.stop()}
        controls={composerControls}
      />
    </section>
  );
}

/**
 * How long the turn took, measured from the message that started it.
 *
 * Returns undefined rather than a guess when the pair is not there — an
 * unlabelled fold is better than a wrong number.
 */
function turnDuration(messages: TranscriptMessage[], position: number): number | undefined {
  const previous = messages[position - 1];
  if (!previous || previous.role !== "user") return undefined;
  const span = messages[position].createdAt - previous.createdAt;
  return span > 0 ? span : undefined;
}

/** Marks a turn that a background schedule started rather than the user. */
function TriggerBadge({ label }: { label: string }) {
  return (
    <p className="flex items-center justify-end gap-1.5 text-[10px] text-ink-faint">
      <ClockIcon className="h-3 w-3" />
      ran in the background · {label}
    </p>
  );
}
