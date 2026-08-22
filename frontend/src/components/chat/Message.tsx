"use client";

/**
 * Message rendering.
 *
 * Assistant replies are plain text from the model. Rather than pull in a
 * Markdown dependency, `MessageBody` handles the two things the model actually
 * emits that need structure: fenced code blocks and paragraph breaks.
 */

import { Markdown } from "@/lib/markdown";
import { GitBranchIcon, HistoryIcon } from "@/components/ui/icons";

export function UserMessage({
  text,
  onRewind,
  onFork,
}: {
  text: string;
  /** Absent while a turn is running, and on a message that cannot be a starting point. */
  onRewind?: () => void;
  onFork?: () => void;
}) {
  return (
    <div className="animate-in group flex justify-end">
      {/* The user's turn is the only thing in the column that gets a bubble.
          The agent's replies are long and often contain code, so boxing them
          too would leave the whole transcript looking like a chat app rather
          than something you read. */}
      <div className="flex max-w-[85%] flex-col items-end gap-1">
        <div className="rounded-2xl rounded-br-md bg-raised px-4 py-2.5">
          <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-ink">
            {text}
          </p>
        </div>

        {/* Hidden until the message is hovered. Every turn carries these, and
            shown always they would draw more attention than the conversation.
            Focus reveals them too, so they are reachable from the keyboard. */}
        {onRewind || onFork ? (
          <div className="flex items-center gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
            {onRewind ? (
              <MessageAction
                icon={<HistoryIcon className="h-3 w-3" />}
                label="Rewind"
                title="Undo everything after this, files included"
                onClick={onRewind}
              />
            ) : null}
            {onFork ? (
              <MessageAction
                icon={<GitBranchIcon className="h-3 w-3" />}
                label="Fork"
                title="Start a second session from this point"
                onClick={onFork}
              />
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function MessageAction({
  icon,
  label,
  title,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  title: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-ink-faint transition-colors hover:bg-hover hover:text-ink"
    >
      {icon}
      {label}
    </button>
  );
}

export function AssistantMessage({
  text,
  streaming = false,
  children,
}: {
  text: string;
  streaming?: boolean;
  /** Tool timeline for this turn, rendered above the reply. */
  children?: React.ReactNode;
}) {
  return (
    <div className="animate-in space-y-2">
      {children}
      {text || streaming ? (
        <MessageBody text={text} streaming={streaming} />
      ) : null}
    </div>
  );
}

/** Splits text into fenced code blocks and prose. */
export function MessageBody({
  text,
  streaming,
}: {
  text: string;
  streaming: boolean;
}) {
  const segments = splitFences(text);

  return (
    <div className="space-y-3">
      {segments.map((segment, index) => {
        const isLast = index === segments.length - 1;

        if (segment.type === "code") {
          return (
            <figure
              key={index}
              className="overflow-hidden rounded-xl border border-line bg-raised"
            >
              {segment.language ? (
                <figcaption className="border-b border-line px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-faint">
                  {segment.language}
                </figcaption>
              ) : null}
              <pre className="overflow-x-auto px-3 py-2.5">
                <code className="font-mono text-[13px] leading-relaxed text-ink-soft">
                  {segment.content}
                </code>
              </pre>
            </figure>
          );
        }

        return (
          <Markdown
            key={index}
            text={segment.content}
            caret={streaming && isLast}
          />
        );
      })}
    </div>
  );
}

type Segment =
  | { type: "text"; content: string }
  | { type: "code"; content: string; language: string };

/**
 * Split on triple-backtick fences. An unterminated fence (mid-stream) is
 * treated as a code block so the layout does not jump when it closes.
 */
function splitFences(text: string): Segment[] {
  const segments: Segment[] = [];
  const pattern = /```(\w*)\n?([\s\S]*?)(?:```|$)/g;
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    const prose = text.slice(cursor, match.index).trim();
    if (prose) segments.push({ type: "text", content: prose });
    segments.push({
      type: "code",
      language: match[1] ?? "",
      content: match[2].replace(/\n$/, ""),
    });
    cursor = pattern.lastIndex;
  }

  const tail = text.slice(cursor).trim();
  if (tail) segments.push({ type: "text", content: tail });
  if (segments.length === 0) segments.push({ type: "text", content: text });

  return segments;
}
