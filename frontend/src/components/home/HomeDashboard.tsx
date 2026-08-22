"use client";

/**
 * The launcher.
 *
 * `/sessions` used to be a paragraph explaining what a session is, next to a
 * sidebar you had to use anyway. Nothing could be started from it. This is the
 * same screen doing its job: describe the agent in one line, then take the task
 * and go — creating the session and sending the first message in one action, so
 * "new session" is never a step the user has to think about.
 */

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { classNames } from "@/lib/format";
import { useAuth } from "@/lib/useAuth";
import { rememberOpeningMessage } from "@/lib/opening-message";
import { useLeftPanel } from "@/components/layout/AppShell";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { ErrorBanner } from "@/components/ui/Feedback";
import {
  ArrowRightIcon,
  ArrowUpIcon,
  BrowserIcon,
  DatabaseIcon,
  PanelIcon,
  SparkIcon,
  TerminalIcon,
  BrainIcon,
} from "@/components/ui/icons";

/**
 * Openers, phrased as the task rather than the category.
 *
 * Each one is something this agent is actually good at, so a first run lands
 * somewhere convincing instead of somewhere it has to apologise.
 */
const STARTERS = [
  {
    icon: <TerminalIcon className="h-4 w-4" />,
    title: "Build something",
    description: "A small module with tests beside it, run for real.",
    prompt:
      "Create a small TypeScript module at /src/queue.ts with tests alongside it, then run the tests.",
  },
  {
    icon: <BrowserIcon className="h-4 w-4" />,
    title: "Run it and look",
    description: "A dev server in the sandbox, previewed in the app.",
    prompt:
      "Build a tiny web page with a backend, start it in the sandbox, and give me the preview link.",
  },
  {
    icon: <BrainIcon className="h-4 w-4" />,
    title: "Teach it about you",
    description: "A preference it will still have next week.",
    prompt:
      "Remember that I prefer TypeScript with strict mode, then tell me what you know about me.",
  },
  {
    icon: <DatabaseIcon className="h-4 w-4" />,
    title: "Work while you are away",
    description: "A scheduled task that runs without you.",
    prompt:
      "Schedule yourself to summarise this workspace every hour, then run it now.",
  },
];

/** What the agent does, in the order it does it. */
const STAGES = ["Plans the work", "Runs the code", "Keeps every version"];

export function HomeDashboard() {
  const router = useRouter();
  const leftPanel = useLeftPanel();
  const { user } = useAuth();

  const [task, setTask] = useState("");
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // The box is the only thing on this screen worth doing, so it takes focus.
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const start = useCallback(
    async (message: string) => {
      const trimmed = message.trim();
      if (!trimmed || starting) return;

      setStarting(true);
      setError(null);
      try {
        const { session } = await api.createSession(undefined, {
          model: user?.settings.defaultModel,
          effort: user?.settings.defaultEffort,
        });
        // Handed over rather than sent from here: the session view owns the
        // stream, and starting a turn against a page about to unmount would
        // drop every event it produced.
        rememberOpeningMessage(session.id, trimmed);
        router.push(`/sessions/${session.id}`);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not start a session.");
        setStarting(false);
      }
    },
    [router, starting, user],
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-canvas">
      <header className="flex h-13 shrink-0 items-center gap-1.5 border-b border-line px-2 sm:px-3">
        <button
          type="button"
          onClick={leftPanel.toggle}
          aria-label="Toggle sessions"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-soft transition-colors hover:bg-hover hover:text-ink"
        >
          <PanelIcon className="h-[18px] w-[18px]" />
        </button>
        <span className="flex-1 truncate text-[14px] font-semibold tracking-tight text-ink">
          Home
        </span>
        <ThemeToggle />
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-12 sm:pt-16">
          <div className="flex justify-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-panel py-1 pl-1.5 pr-3 shadow-soft">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent/12 text-accent">
                <SparkIcon className="h-3 w-3" />
              </span>
              <span className="text-[11px] font-semibold uppercase tracking-[0.09em] text-ink-soft">
                Durable Agent
              </span>
            </span>
          </div>

          <h1 className="mt-6 text-center text-[38px] font-semibold leading-[1.12] tracking-[-0.02em] text-ink sm:text-[46px]">
            What should we
            <br />
            <span className="text-accent">build today?</span>
          </h1>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-x-2 gap-y-2">
            {STAGES.map((stage, index) => (
              <span key={stage} className="flex items-center gap-2">
                <span className="rounded-full border border-line bg-panel px-3 py-1.5 text-[12.5px] text-ink-soft">
                  {stage}
                </span>
                {index < STAGES.length - 1 ? (
                  <ArrowRightIcon className="h-3.5 w-3.5 text-ink-faint" />
                ) : null}
              </span>
            ))}
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              void start(task);
            }}
            className="mt-9 overflow-hidden rounded-2xl border border-line bg-panel shadow-soft transition-colors focus-within:border-line-strong"
          >
            <textarea
              ref={inputRef}
              value={task}
              onChange={(event) => setTask(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void start(task);
                }
              }}
              rows={3}
              disabled={starting}
              placeholder="e.g. Add rate limiting to the login endpoint and write tests…"
              className="block w-full resize-none bg-transparent px-4 pb-2 pt-4 text-[15px] leading-6 text-ink outline-none placeholder:text-ink-faint disabled:opacity-60"
            />

            <div className="flex items-center gap-2 px-3 pb-3">
              <span className="text-[11.5px] text-ink-faint">
                Enter to start · Shift+Enter for a new line
              </span>
              <span className="flex-1" />
              <button
                type="submit"
                disabled={!task.trim() || starting}
                className={classNames(
                  "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium transition-opacity",
                  "bg-ink text-canvas hover:opacity-90",
                  "disabled:cursor-not-allowed disabled:bg-raised disabled:text-ink-faint disabled:opacity-100",
                )}
              >
                {starting ? "Starting…" : "Run"}
                <ArrowUpIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>

          {error ? (
            <div className="mt-3">
              <ErrorBanner message={error} onDismiss={() => setError(null)} />
            </div>
          ) : null}

          <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
            {STARTERS.map((starter) => (
              <button
                key={starter.title}
                type="button"
                disabled={starting}
                onClick={() => {
                  setTask(starter.prompt);
                  inputRef.current?.focus();
                }}
                className={classNames(
                  "group relative flex items-center gap-3 overflow-hidden rounded-xl border border-line bg-panel p-3 text-left",
                  "transition-[border-color,background-color,transform] duration-150",
                  "hover:-translate-y-px hover:border-line-strong hover:bg-hover hover:shadow-soft",
                  "focus-visible:border-line-strong focus-visible:outline-none",
                  "disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0",
                )}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-accent/15 bg-accent/10 text-accent transition-colors group-hover:bg-accent/15">
                  {starter.icon}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-medium text-ink">
                    {starter.title}
                  </span>
                  {/* Balanced so a two-line description does not leave one word
                      stranded on the second line at the 2-up width. */}
                  <span className="mt-0.5 block text-[12.5px] leading-snug text-ink-faint [text-wrap:balance]">
                    {starter.description}
                  </span>
                </span>

                <ArrowRightIcon className="h-3.5 w-3.5 shrink-0 text-ink-faint transition-all group-hover:translate-x-0.5 group-hover:text-ink-soft" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
