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
import { ErrorBanner } from "@/components/ui/Feedback";
import {
  ArrowRightIcon,
  BrainIcon,
  ClockIcon,
  SparkIcon,
  TerminalIcon,
} from "@/components/ui/icons";
import { UserMessage } from "./Message";
import { Composer } from "./Composer";
import { PlanStrip } from "./PlanStrip";
import { Proposals } from "./Proposals";
import { TurnTimeline } from "./TurnTimeline";
import { ThinkingPanel } from "./ThinkingPanel";

/**
 * Openers, labelled.
 *
 * The prompt is what gets sent; the label is what gets read. Three walls of
 * sentence case are a paragraph you have to parse before you can pick — a verb
 * and a line of detail is a choice you can make at a glance.
 */
const SUGGESTIONS = [
  {
    icon: BrainIcon,
    label: "Teach it about you",
    hint: "A preference it still has next week",
    prompt:
      "Remember that I prefer TypeScript with strict mode, then tell me what you know about me.",
  },
  {
    icon: TerminalIcon,
    label: "Build something",
    hint: "A module with tests, run for real",
    prompt:
      "Create a small TypeScript module at /src/queue.ts with tests alongside it.",
  },
  {
    icon: ClockIcon,
    label: "Work while you are away",
    hint: "A schedule that runs without you",
    prompt:
      "Schedule yourself to summarise this workspace every hour, then run it now.",
  },
];

/** The three facts the headline above is asking you to believe. */
const PROOF = [
  ["~2s", "sandbox boot"],
  ["$0", "between turns"],
  ["every write", "versioned"],
];

/**
 * The opening screen of a session with nothing in it yet.
 *
 * Deliberately not centred in the full column: a headline floating in the
 * vertical middle of a tall empty canvas reads as a loading state. Anchored
 * near the top, with the openers directly beneath it, it reads as a start.
 */
function SessionIntro({ onSend }: { onSend: (message: string) => void }) {
  return (
    <div className="pt-6 sm:pt-10">
      <div className="flex flex-col items-center text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-[18px] border border-line bg-panel text-accent shadow-soft">
          <SparkIcon className="h-6 w-6" />
        </span>

        {/* The serif italic carries the claim, as it does on the front door. */}
        <h2 className="mt-5 max-w-[20ch] text-[26px] font-semibold leading-[1.15] tracking-[-0.03em] text-ink sm:text-[30px]">
          This agent has{" "}
          <span className="font-serif text-[1.08em] font-normal italic text-accent">
            no machine.
          </span>
        </h2>

        <p className="mt-3.5 max-w-[46ch] text-[13.5px] leading-relaxed text-ink-soft">
          Its files, memory, skills and schedule are rows in Durable Object
          SQLite. Nothing boots, nothing idles, and everything is still here
          tomorrow.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-1.5">
          {PROOF.map(([value, label]) => (
            <span
              key={label}
              className="flex items-center gap-1.5 rounded-full border border-line bg-panel px-3 py-1.5 shadow-soft"
            >
              <span className="font-mono text-[11.5px] font-medium text-ink">
                {value}
              </span>
              <span className="text-[11.5px] text-ink-faint">{label}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="mt-9 grid gap-2.5 sm:grid-cols-3">
        {SUGGESTIONS.map(({ icon: Icon, label, hint, prompt }) => (
          <button
            type="button"
            key={label}
            onClick={() => onSend(prompt)}
            title={prompt}
            className="group flex flex-col items-start rounded-[16px] border border-line bg-panel p-3.5 text-left shadow-soft transition-[transform,border-color] duration-150 hover:-translate-y-px hover:border-line-strong"
          >
            <span className="flex w-full items-start justify-between gap-2">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-raised text-accent transition-colors group-hover:bg-hover">
                <Icon className="h-4 w-4" />
              </span>
              <ArrowRightIcon className="mt-2.5 h-3.5 w-3.5 shrink-0 text-ink-faint transition-all group-hover:translate-x-0.5 group-hover:text-ink-soft" />
            </span>
            <span className="mt-3.5 text-[13.5px] font-semibold tracking-[-0.01em] text-ink">
              {label}
            </span>
            <span className="mt-1 text-[12px] leading-snug text-ink-faint">
              {hint}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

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
          {isEmpty ? <SessionIntro onSend={onSend} /> : null}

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
