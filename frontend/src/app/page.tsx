"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { Terrain } from "@/components/landing/Terrain";
import { useAuth } from "@/lib/useAuth";

/* ------------------------------------------------------------------ *
 * Durable Agent — marketing landing page.
 *
 * The app itself lives at /sessions; this is the front door, and it is
 * deliberately a different room. The product surface is a dark, near
 * monochrome working environment. This page is paper: one warm hue, four
 * lightness steps, drawn scenery, and a serif italic that finishes every
 * headline the grotesk starts.
 *
 * Rules held throughout:
 *   - Light only. The theme toggle belongs to the app, not the front door;
 *     a landing page that changes character on a switch has no character.
 *   - Two type voices, no third. Grotesk for structure, serif italic for the
 *     clause that carries the feeling. Mono only inside product chrome.
 *   - Nothing is claimed that is not true. There are no customer logos here
 *     because there are no customers; the strip runs on the stack instead,
 *     and the quotes section quotes the system's own record.
 *   - Scenery is drawn, not photographed (see components/landing/Terrain).
 *
 * The pitch is unchanged: a real Linux sandbox for execution, Durable Object
 * SQLite for everything that has to outlive it.
 * ------------------------------------------------------------------ */

export default function LandingPage() {
  return (
    /* data-theme is pinned so the app's dark tokens cannot leak in through an
       ancestor; the landing palette itself lives under `.landing`. */
    <div data-theme="light" className="landing min-h-full">
      <Nav />
      <main>
        <Hero />
        <About />
        <StackStrip />
        <Capabilities />
        <InsideTheAgent />
        <Process />
        <Audience />
        <Proof />
      </main>
      <Footer />
    </div>
  );
}

/* ================================================================== *
 * Shared
 * ================================================================== */

const SECTIONS = [
  ["#about", "About"],
  ["#capabilities", "Capabilities"],
  ["#inside", "Inside the agent"],
  ["#process", "How it works"],
  ["#proof", "Proof"],
] as const;

const REPO = "https://github.com/Sompalkar/Durable-Agent";

const shell = "mx-auto w-full max-w-[1180px] px-5 sm:px-8";

function Arrow({ className = "" }: { className?: string }) {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden
      className={className}
    >
      <path
        d="M6 3.5 10.5 8 6 12.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Filled, warm-black, pill. The only high-contrast object on the page. */
function DarkButton({
  href,
  children,
  className = "",
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  const external = href.startsWith("http");
  const cls = `l-btn-dark group inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[13.5px] font-semibold ${className}`;
  const inner = (
    <>
      {children}
      <Arrow className="transition-transform duration-200 group-hover:translate-x-0.5" />
    </>
  );
  return external ? (
    <a href={href} target="_blank" rel="noreferrer" className={cls}>
      {inner}
    </a>
  ) : (
    <Link href={href} className={cls}>
      {inner}
    </Link>
  );
}

/** The quiet twin: an underline, not a border. */
function TextLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      className="group inline-flex items-center gap-1.5 border-b border-current pb-0.5 text-[13.5px] font-semibold l-1 transition-opacity hover:opacity-65"
    >
      {children}
      <Arrow className="transition-transform duration-200 group-hover:translate-x-0.5" />
    </a>
  );
}

/**
 * Section label. `rule="side"` puts a hairline to the right of it for a
 * left-aligned section; `rule="both"` centres it between two.
 */
function Kicker({
  children,
  rule = "side",
}: {
  children: React.ReactNode;
  rule?: "side" | "both";
}) {
  const line = <span className="h-px w-10 bg-current opacity-25" />;
  return (
    <div
      className={`flex items-center gap-3 text-[12px] tracking-[0.01em] l-3 ${
        rule === "both" ? "justify-center" : ""
      }`}
    >
      {rule === "both" && line}
      <span>{children}</span>
      {line}
    </div>
  );
}

/** Small rounded icon tile used on every card. */
function Tile({ children }: { children: React.ReactNode }) {
  return (
    <span className="l-sand flex h-11 w-11 items-center justify-center rounded-[13px] l-1">
      {children}
    </span>
  );
}

function LearnMore({ href }: { href: string }) {
  return (
    <a
      href={href}
      className="group inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-semibold l-1 transition-colors hover:bg-[var(--l-sand)]"
    >
      Learn more
      <Arrow className="transition-transform duration-200 group-hover:translate-x-0.5" />
    </a>
  );
}

/* ================================================================== *
 * Navigation
 * ================================================================== */

function Nav() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [lifted, setLifted] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setLifted(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  /* A dropdown that survives a click outside is a dropdown you have to fight. */
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <header
      className={`sticky top-0 z-50 transition-colors duration-300 ${
        lifted
          ? "border-b l-line bg-[color-mix(in_srgb,var(--l-cream)_86%,transparent)] backdrop-blur-xl"
          : "border-b border-transparent"
      }`}
    >
      <div className={`${shell} flex h-[68px] items-center gap-4`}>
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <Logo />
          <span className="text-[16px] font-semibold tracking-[-0.03em]">
            Durable Agent
          </span>
        </Link>

        {/* Centre cluster. On the reference this is a menu trigger beside a
            single soft-chip action; the same two roles here. */}
        <div
          ref={menuRef}
          className="relative mx-auto hidden items-center gap-1 md:flex"
        >
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="flex items-center gap-1.5 rounded-full px-4 py-2 text-[13.5px] font-medium l-1 transition-colors hover:bg-[color-mix(in_srgb,var(--l-sand)_70%,transparent)]"
          >
            Show menu
            <svg
              width="12"
              height="12"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden
              className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`}
            >
              <path
                d="M4 6.5 8 10.5 12 6.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          <a
            href={REPO}
            target="_blank"
            rel="noreferrer"
            className="l-btn-quiet rounded-full px-4 py-2 text-[13.5px] font-medium"
          >
            View the source
          </a>

          {open && (
            <div className="l-card l-shadow absolute left-0 top-[calc(100%+10px)] w-60 overflow-hidden rounded-2xl border l-line p-1.5">
              {SECTIONS.map(([href, label]) => (
                <a
                  key={href}
                  href={href}
                  onClick={() => setOpen(false)}
                  className="block rounded-xl px-3 py-2.5 text-[13.5px] font-medium l-link transition-colors hover:bg-[var(--l-page)]"
                >
                  {label}
                </a>
              ))}
            </div>
          )}
        </div>

        <div className="ml-auto flex items-center gap-2 md:ml-0">
          {!user && (
            <Link
              href="/login"
              className="hidden rounded-full px-3 py-2 text-[13.5px] font-medium l-link sm:block"
            >
              Sign in
            </Link>
          )}
          <DarkButton href={user ? "/sessions" : "/register"}>
            {user ? "Open app" : "Sign up"}
          </DarkButton>
        </div>
      </div>
    </header>
  );
}

/* ================================================================== *
 * Hero
 * ================================================================== */

function Hero() {
  const { user } = useAuth();

  return (
    <section id="top" className="relative -mt-[68px] overflow-hidden">
      <Terrain variant="rocks" className="l-grain" />
      {/* The page colour, pulled back over the base of the scenery so the hero
          hands off to the next section instead of ending at a seam. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] h-64 bg-gradient-to-b from-transparent to-[var(--l-page)]" />

      <div className={`${shell} relative z-[3] pb-0 pt-[136px] text-center`}>
        <div className="l-rise">
          <Kicker rule="both">
            Cloud agent · real sandbox · state that outlives the container
          </Kicker>
        </div>

        <h1 className="l-display l-rise mx-auto mt-7 max-w-[24ch]">
          A cloud coding agent
          <br />
          <span className="serif">that never loses its place.</span>
        </h1>

        <p className="l-lead l-rise mx-auto mt-6 max-w-[62ch]">
          It boots a real Linux sandbox when there is something to execute, and
          keeps every file, memory and skill in SQLite that outlives it. Close
          the tab — the turn keeps going, and tomorrow it still knows you.
        </p>

        <div className="l-rise mt-9 flex flex-wrap items-center justify-center gap-x-7 gap-y-4">
          <DarkButton href={user ? "/sessions" : "/register"}>
            Start a session
          </DarkButton>
          <TextLink href="#process">See how it works</TextLink>
        </div>

        {/* The product, sitting into the fold rather than floating above it. */}
        <div className="l-rise relative mt-16 translate-y-px">
          <ProductMock />
        </div>
      </div>
    </section>
  );
}

/** A stylised snapshot of a live session. */
function ProductMock() {
  return (
    <div className="l-shadow-lg relative overflow-hidden rounded-t-[18px] border border-b-0 border-[var(--l-dark-line)] bg-[var(--l-dark-2)] text-left">
      <div className="flex flex-wrap items-center gap-4 border-b border-[var(--l-dark-line)] px-5 py-4 sm:px-7 sm:py-5">
        <div className="flex gap-1.5">
          <Dot color="#e0725f" />
          <Dot color="#dfa54a" />
          <Dot color="#66a86f" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-[15px] font-semibold text-[var(--l-dark-ink)]">
            queue-module · session
          </div>
          <div className="truncate text-[11.5px] text-[var(--l-dark-ink-3)]">
            Durable Object SQLite · sandbox attached
          </div>
        </div>
        <div className="ml-auto hidden items-center gap-2 lg:flex">
          <StatusChip label="RUNNING NPM TEST" state="7 passed" />
          <StatusChip label="REVISION V4 WRITTEN" state="Saved" />
        </div>
      </div>

      <div className="grid gap-4 p-4 sm:gap-5 sm:p-5 lg:grid-cols-[1fr_1.15fr]">
        {/* Left: the composer half. */}
        <div className="rounded-2xl border border-[var(--l-dark-line)] bg-[color-mix(in_srgb,var(--l-dark)_70%,transparent)] p-3">
          <div className="flex flex-wrap gap-1.5">
            {["Write code", "Memory", "Skills", "Shell", "Schedule"].map(
              (t, i) => (
                <span
                  key={t}
                  className={`rounded-lg px-2.5 py-1.5 text-[12px] ${
                    i === 0
                      ? "bg-[color-mix(in_srgb,var(--l-dark-ink)_12%,transparent)] font-medium text-[var(--l-dark-ink)]"
                      : "text-[var(--l-dark-ink-3)]"
                  }`}
                >
                  {t}
                </span>
              ),
            )}
          </div>

          <div className="mt-3 rounded-xl border border-[var(--l-dark-line)] px-3.5 py-3">
            <p className="font-mono text-[12.5px] leading-relaxed text-[var(--l-dark-ink-2)]">
              <span className="cursor-blink text-[var(--l-dark-ink)]">|</span>{" "}
              Fix the retry backoff in the queue module and prove it with tests.
            </p>
          </div>

          <div className="mt-3 space-y-1.5">
            <ToolRow name="remember" arg="prefers strict TypeScript" ms={9} />
            <ToolRow name="write_file" arg="/src/queue.ts" ms={12} />
            <ToolRow name="edit_file" arg="/src/queue.ts · +6 −1" ms={8} />
            <ToolRow name="save_skill" arg="build-tested-module" ms={5} />
          </div>
        </div>

        {/* Right: the sandbox half, streaming. */}
        <div className="rounded-2xl border border-[var(--l-dark-line)] bg-[color-mix(in_srgb,var(--l-dark)_45%,transparent)] p-4">
          <p className="font-mono text-[12px] text-[var(--l-dark-ink-2)]">
            Booting sandbox · warm in 1.9s …
          </p>

          <div className="mt-3 rounded-xl border border-[var(--l-dark-line)] p-3.5">
            <p className="text-[12.5px] font-semibold text-[var(--l-dark-ink)]">
              Agent reasoning path
            </p>
            <ol className="mt-2.5 space-y-1.5 font-mono text-[11.5px] leading-relaxed text-[var(--l-dark-ink-2)]">
              {[
                "Read queue.ts:44 — backoff is linear, not exponential",
                "Rewrote retry schedule; added 3 regression cases",
                "npm test — 7 passed, 7 total, exit 0",
              ].map((line, i) => (
                <li key={line} className="flex gap-2.5">
                  <span className="shrink-0 text-[var(--l-dark-ink-3)]">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="min-w-0">{line}</span>
                </li>
              ))}
            </ol>
          </div>

          <p className="mt-3 flex items-center gap-2 font-mono text-[12px] text-[var(--l-dark-ink)]">
            <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-[#66a86f]" />
            Drafting the pull request body …
          </p>
          <p className="mt-1.5 font-mono text-[11.5px] text-[var(--l-dark-ink-3)]">
            Turn cost $0.0142 · session idles at $0
          </p>
        </div>
      </div>
    </div>
  );
}

function Dot({ color }: { color: string }) {
  return (
    <span
      className="h-[11px] w-[11px] rounded-full"
      style={{ backgroundColor: color }}
    />
  );
}

function StatusChip({ label, state }: { label: string; state: string }) {
  return (
    <span className="flex items-center gap-2.5 rounded-full border border-[var(--l-dark-line)] py-1.5 pl-3.5 pr-1.5">
      <span className="font-mono text-[10.5px] tracking-[0.1em] text-[var(--l-dark-ink-3)]">
        {label}
      </span>
      <span className="flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--l-dark-ink)_10%,transparent)] px-2.5 py-1 text-[10.5px] font-medium text-[var(--l-dark-ink)]">
        {state}
        <svg width="10" height="10" viewBox="0 0 16 16" fill="none" aria-hidden>
          <path
            d="m3.5 8.5 3 3 6-7"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </span>
  );
}

function ToolRow({ name, arg, ms }: { name: string; arg: string; ms: number }) {
  return (
    <div className="flex items-center gap-2.5 font-mono text-[12px]">
      <span className="shrink-0 text-[#d8a86a]">{name}</span>
      <span className="truncate text-[var(--l-dark-ink-2)]">{arg}</span>
      <span className="ml-auto shrink-0 text-[var(--l-dark-ink-3)]">{ms}ms</span>
    </div>
  );
}

/* ================================================================== *
 * About
 * ================================================================== */

function About() {
  const { user } = useAuth();

  return (
    <section id="about" className="l-page relative">
      <div className={`${shell} grid gap-12 py-24 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16 lg:py-28`}>
        <div>
          <Kicker>About Durable Agent</Kicker>

          <h2 className="l-h2 mt-6 max-w-[23ch]">
            Most agents keep their memory in the box that dies,{" "}
            <span className="serif">so every session starts from zero.</span>
          </h2>

          <p className="l-body mt-6 max-w-[52ch]">
            This one splits the two apart. Execution is disposable — a container
            rented for the seconds a command takes. State is not: files,
            revisions, memory, skills and schedules are rows in SQLite sitting
            with the agent at the edge, costing nothing while nobody is looking.
          </p>

          <div className="mt-8">
            <DarkButton href={user ? "/sessions" : "/register"}>
              Start building
            </DarkButton>
          </div>

          <div className="mt-8 flex items-center gap-3">
            <span className="flex -space-x-2">
              {["#8d795b", "#a08c6c", "#6d5c44"].map((c) => (
                <span
                  key={c}
                  className="h-7 w-7 rounded-full border-2 border-[var(--l-page)]"
                  style={{ backgroundColor: c }}
                />
              ))}
            </span>
            <span className="text-[13px] l-2">
              Five Durable Objects, one stateless Worker, zero servers
            </span>
          </div>
        </div>

        {/* Scenery framing a single number. Everything else on the page is a
            sentence; this is the one place a figure gets the room. */}
        <div className="l-shadow-lg relative aspect-[4/3] overflow-hidden rounded-[22px] sm:aspect-[16/11]">
          <Terrain variant="peaks" className="l-grain" />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(23,18,14,.06),rgba(23,18,14,.46))]" />

          <div className="absolute inset-x-4 bottom-4 rounded-[18px] border border-white/12 bg-[color-mix(in_srgb,var(--l-dark-2)_70%,transparent)] p-5 backdrop-blur-md sm:inset-x-6 sm:bottom-6 sm:p-6">
            <div className="text-[2.4rem] font-semibold leading-none tracking-[-0.04em] text-[var(--l-dark-ink)]">
              $0
            </div>
            <div className="mt-2.5 text-[15px] font-semibold text-[var(--l-dark-ink)]">
              Between turns
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--l-dark-ink-2)]">
              A session that is not being used is a few rows in a database. It
              wakes on request, does the work, and goes back to costing nothing
              — with everything still there tomorrow.
            </p>
          </div>

          {/* Window chrome, so the frame reads as a screen rather than a photo. */}
          <div className="absolute left-5 top-5 flex gap-1.5">
            <Dot color="#e0725f" />
            <Dot color="#dfa54a" />
            <Dot color="#66a86f" />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ================================================================== *
 * Stack strip
 * ================================================================== */

const STACK = [
  "Cloudflare Workers",
  "Durable Objects",
  "SQLite",
  "Hono",
  "Next.js",
  "Linux sandbox",
  "MongoDB",
  "Express",
] as const;

function StackStrip() {
  return (
    <section className="l-page border-y l-line py-7">
      <div className="l-fade-x overflow-hidden">
        <div className="l-marquee-track">
          {/* Rendered twice so the translate(-50%) loop is seamless. */}
          {[0, 1].map((copy) => (
            <div key={copy} className="flex shrink-0" aria-hidden={copy === 1}>
              {STACK.map((name) => (
                <span
                  key={name}
                  className="flex items-center gap-3 whitespace-nowrap px-8 text-[16px] font-medium l-3"
                >
                  <span className="h-[7px] w-[7px] rotate-45 bg-current opacity-45" />
                  {name}
                  <span className="ml-8 h-4 w-px bg-current opacity-20" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ================================================================== *
 * Capabilities
 * ================================================================== */

const CAPABILITIES = [
  {
    icon: <IconTerminal />,
    title: "A real Linux sandbox",
    body: "Install packages, run the suite, read the exit code. It boots in about two seconds, streams output line by line while it works, and is torn down when the turn ends.",
    href: "#process",
  },
  {
    icon: <IconBranch />,
    title: "Issue, branch, pull request",
    body: "Pick a GitHub issue and it goes the whole way — edits, commits, and a PR body citing every command it ran with its exit code. You press the button that opens it.",
    href: "#process",
  },
  {
    icon: <IconLayers />,
    title: "Versioned workspace",
    body: "Every write is a new revision, so a review-ready diff between any two versions is two rows compared. No git server sitting behind it.",
    href: "#inside",
  },
  {
    icon: <IconShield />,
    title: "Memory that carries over",
    body: "What it learns about you and your codebase survives into an empty new session — no tool call, it simply already knows. Skills are procedures saved once and replayed.",
    href: "#inside",
  },
];

function Capabilities() {
  return (
    <section id="capabilities" className="l-sand relative overflow-hidden">
      <Terrain variant="ridge" className="opacity-90" />

      <div className={`${shell} relative z-[1] py-24 lg:py-28`}>
        <Kicker>Capabilities</Kicker>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1fr] lg:items-end lg:gap-16">
          <h2 className="l-h2 max-w-[26ch]">
            Built for work that <span className="serif">keeps going</span>{" "}
            without you.
          </h2>
          <p className="l-body max-w-[46ch] lg:justify-self-end lg:text-right">
            Each capability exists because there was somewhere durable to put
            things — which is why they shipped instead of becoming a roadmap.
          </p>
        </div>

        <div className="mt-14 grid gap-5 sm:grid-cols-2">
          {CAPABILITIES.map((c) => (
            <article
              key={c.title}
              className="l-card group rounded-[22px] border l-line p-6 l-lift sm:p-7"
            >
              <div className="flex items-start justify-between gap-4">
                <Tile>{c.icon}</Tile>
                <LearnMore href={c.href} />
              </div>
              <h3 className="l-h3 mt-7">{c.title}</h3>
              <p className="l-body mt-2.5 max-w-[44ch]">{c.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ================================================================== *
 * Inside the agent
 * ================================================================== */

function InsideTheAgent() {
  const { user } = useAuth();

  return (
    <section id="inside" className="l-cream">
      <div className={`${shell} py-24 lg:py-28`}>
        <Kicker>Inside the agent</Kicker>

        <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
          <h2 className="l-h2 max-w-[24ch]">
            A workspace where the agent{" "}
            <span className="serif">shows its working.</span>
          </h2>
          <DarkButton href={user ? "/sessions" : "/register"}>
            Get started
          </DarkButton>
        </div>

        <div className="l-shadow-lg relative mt-12 aspect-[16/10] overflow-hidden rounded-[24px] sm:aspect-[16/8] lg:aspect-[16/7]">
          <Terrain variant="peaks" className="l-grain" />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(23,18,14,.1),rgba(23,18,14,.44))]" />

          <div className="absolute inset-x-4 top-1/2 -translate-y-1/2 rounded-[20px] border border-white/12 bg-[color-mix(in_srgb,var(--l-dark-2)_72%,transparent)] p-4 backdrop-blur-md sm:inset-x-8 sm:p-5">
            <div className="flex items-center gap-3">
              <div className="flex gap-1.5">
                <Dot color="#e0725f" />
                <Dot color="#dfa54a" />
                <Dot color="#66a86f" />
              </div>
              <span className="truncate font-mono text-[12px] text-[var(--l-dark-ink-2)]">
                durable-agent » working issue #14
              </span>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {[
                {
                  tag: "PLAN",
                  title: "Extract retry policy",
                  meta: "3 files · 184 lines",
                },
                {
                  tag: "SANDBOX",
                  title: "npm test",
                  meta: "7 passed · exit 0 · 4.1s",
                },
                {
                  tag: "AWAITING YOU",
                  title: "Open the pull request",
                  meta: "branch pushed · body drafted",
                },
              ].map((card) => (
                <div
                  key={card.tag}
                  className="rounded-[15px] border border-white/10 bg-[color-mix(in_srgb,var(--l-dark)_55%,transparent)] p-3.5"
                >
                  <span className="inline-flex rounded-full bg-[color-mix(in_srgb,var(--l-dark-ink)_12%,transparent)] px-2.5 py-1 font-mono text-[10px] tracking-[0.1em] text-[var(--l-dark-ink-2)]">
                    {card.tag}
                  </span>
                  <p className="mt-3 text-[15px] font-semibold tracking-[-0.02em] text-[var(--l-dark-ink)]">
                    {card.title}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[var(--l-dark-ink-3)]">
                    {card.meta}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ================================================================== *
 * Process
 * ================================================================== */

const STEPS = [
  {
    step: "01",
    title: "Connect",
    body: "Point it at a repository. It is pulled as a single tarball and unpacked into SQLite — one request, not one per file — then an open issue becomes the task.",
    chips: ["repo attached · 4,289 files indexed"],
    art: (
      <pre className="font-mono text-[11px] leading-[1.75] text-[var(--l-dark-ink-2)]">
        {`$ attach github.com/you/queue-module
  fetching tarball ......... 100%
  unpacking into SQLite .... 4,289 files
  indexing symbols ......... done
  issue #14 selected`}
      </pre>
    ),
  },
  {
    step: "02",
    title: "Collaborate",
    body: "It reads, plans and edits while you watch. Every tool call and every line of command output streams to the browser in the order it happened — and it takes notes as it goes.",
    chips: ["Drafted plan", "Wrote 4 files", "Remembered 2 facts"],
    art: (
      <div className="space-y-2">
        {[
          ["Update retry policy", "backoff is linear at queue.ts:44"],
          ["Run the suite", "7 passed · exit 0"],
        ].map(([t, s]) => (
          <div
            key={t}
            className="rounded-xl border border-white/10 bg-[color-mix(in_srgb,var(--l-dark)_60%,transparent)] px-3.5 py-2.5"
          >
            <p className="text-[12.5px] font-semibold text-[var(--l-dark-ink)]">
              {t}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-[var(--l-dark-ink-3)]">
              {s}
            </p>
          </div>
        ))}
      </div>
    ),
  },
  {
    step: "03",
    title: "Ship, then keep reviewing",
    body: "Branch, commit, and a pull request whose body is the proof. An alarm then wakes the session to poll the review thread — days later, with the tab closed and the container long gone.",
    chips: ["PR #2 · Cyber-UPS"],
    art: (
      <div className="relative flex h-full items-center justify-center">
        <span className="l-breathe absolute h-28 w-28 rounded-full bg-[var(--l-glow)] blur-xl" />
        <span className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--l-glow)] text-[var(--l-dark-2)]">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path
              d="M6 3v12m0 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm12-6a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm0 0v2a4 4 0 0 1-4 4h-3"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </div>
    ),
  },
];

function Process() {
  return (
    <section id="process" className="l-page relative overflow-hidden">
      <Terrain variant="ridge" className="opacity-90" />

      <div className={`${shell} relative z-[1] py-24 lg:py-28`}>
        <Kicker rule="both">Process</Kicker>
        <h2 className="l-h2 mx-auto mt-6 max-w-[26ch] text-center">
          From an open issue to a pull request{" "}
          <span className="serif">that proves itself.</span>
        </h2>

        <div className="relative mx-auto mt-16 max-w-[880px]">
          {/* The spine. Hidden on small screens, where the cards stack and a
              vertical rule would just be a stray line down the margin. */}
          <span className="absolute left-[27px] top-4 hidden h-[calc(100%-2rem)] w-px bg-[var(--l-line-2)] sm:block" />

          <ol className="space-y-6">
            {STEPS.map((s, i) => (
              <li key={s.step} className="relative sm:pl-20">
                <span
                  className={`absolute left-0 top-8 hidden h-14 w-14 items-center justify-center rounded-full font-mono text-[13px] sm:flex ${
                    i === 1
                      ? "l-btn-dark"
                      : "l-page border l-line-2 l-3"
                  }`}
                >
                  {s.step}
                </span>

                <article className="l-card l-shadow grid gap-5 rounded-[22px] border l-line p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center sm:gap-6 sm:p-5">
                  <div className="relative min-h-[168px] overflow-hidden rounded-[16px] border border-[var(--l-dark-line)] bg-[var(--l-dark-2)] p-4">
                    <Terrain
                      variant="peaks"
                      className="opacity-25 mix-blend-luminosity"
                    />
                    <div className="relative h-full">{s.art}</div>
                  </div>

                  <div className="sm:pr-3">
                    <span className="font-mono text-[12px] l-3 sm:hidden">
                      {s.step}
                    </span>
                    <h3 className="l-h3 l-h3-lg mt-1 sm:mt-0">
                      {s.title}
                    </h3>
                    <p className="l-body mt-2.5">{s.body}</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {s.chips.map((c) => (
                        <span
                          key={c}
                          className="l-page rounded-lg px-3 py-2 font-mono text-[11.5px] l-2"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>
                </article>
              </li>
            ))}
          </ol>
        </div>

        {/* The deliberate limit. An agent that can merge its own work is a
            liability, not a feature — so it is named rather than implied. */}
        <p className="l-body mx-auto mt-10 max-w-[58ch] text-center">
          <span className="l-1 font-semibold">Where it stops:</span>{" "}
          It can
          write, test, commit and push. Opening the pull request is a button you
          press. Nothing reaches someone else&apos;s repository without a person
          deciding it should.
        </p>
      </div>
    </section>
  );
}

/* ================================================================== *
 * Audience
 * ================================================================== */

const AUDIENCE = [
  {
    icon: <IconCode />,
    title: "Solo builders",
    body: "Hand it an issue and close the laptop. It works the task through a real test suite and has the branch waiting, without a machine of yours left running.",
  },
  {
    icon: <IconClock />,
    title: "Maintainers",
    body: "Background agents wake on a schedule, triage what came in overnight, and answer the review threads on their own pull requests without being asked.",
  },
  {
    icon: <IconStack />,
    title: "Platform engineers",
    body: "Five Durable Objects, one stateless Worker, a sandbox per command. Every piece of state is addressed by name, so a session belongs to a user by arithmetic.",
  },
];

function Audience() {
  return (
    <section className="l-sand">
      <div className={`${shell} py-24 lg:py-28`}>
        <Kicker rule="both">Who it&apos;s for</Kicker>
        <h2 className="l-h2 mx-auto mt-6 max-w-[17ch] text-center">
          Built for people who ship{" "}
          <span className="serif">between other things.</span>
        </h2>

        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {AUDIENCE.map((a) => (
            <article
              key={a.title}
              className="l-card rounded-[22px] border l-line p-6 l-lift sm:p-7"
            >
              <Tile>{a.icon}</Tile>
              <h3 className="l-h3 mt-7">{a.title}</h3>
              <p className="l-body mt-2.5">{a.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ================================================================== *
 * Proof
 * ================================================================== */

/*
 * Where the reference page carries customer testimonials, this one carries the
 * record. There are no customers to quote yet, and invented ones would be the
 * one dishonest thing on an otherwise literal page — so the section quotes the
 * system's own log instead, and says so in the heading.
 */
const PROOF = [
  {
    quote:
      "Read the issue, edited the code, ran the suite in a real sandbox, and opened a pull request whose body cites every command with its exit code.",
    source: "PR #2 · Cyber-UPS",
    detail: "A real repository, end to end",
    href: "https://github.com/Sompalkar/Cyber-UPS/pull/2",
  },
  {
    quote:
      "An alarm woke the session days after the container that built it was destroyed. It rebuilt the diff, addressed the review comment, and pushed — nobody watching.",
    source: "SchedulerDO · alarm run",
    detail: "ctx.storage.setAlarm(), no cron service",
  },
  {
    quote:
      "Second session on the same repository opened already knowing the conventions from the first. No tool call, no context stuffing — the rows were simply still there.",
    source: "BrainDO · repo memory",
    detail: "Memory outlives the workspace",
  },
  {
    quote:
      "Sandbox warm in about two seconds, a turn costing roughly a cent and a half, and a session sitting at zero between turns because nothing is running.",
    source: "Session metering",
    detail: "Per-turn cost, per-account balance",
  },
];

function Proof() {
  const [i, setI] = useState(1);
  const n = PROOF.length;

  const go = useCallback(
    (d: number) => setI((v) => (v + d + n) % n),
    [n],
  );

  return (
    <section id="proof" className="l-cream overflow-hidden">
      <div className={`${shell} py-24 lg:py-28`}>
        <Kicker rule="both">Proof</Kicker>
        <h2 className="l-h2 mx-auto mt-6 max-w-[28ch] text-center">
          No testimonials yet —{" "}
          <span className="serif">so here is the record instead.</span>
        </h2>

        <div className="relative mt-14">
          {/* A peek-either-side carousel: the neighbours stay on screen and
              recede, so the row reads as a longer list than it shows. */}
          <div
            className="overflow-hidden"
            style={{ "--cw": "min(560px, 84vw)" } as React.CSSProperties}
          >
            <div
              className="relative left-1/2 flex w-max transition-transform duration-500 ease-[cubic-bezier(0.22,0.7,0.2,1)]"
              style={{
                transform: `translateX(calc(-1 * (${i} + 0.5) * var(--cw)))`,
              }}
            >
              {PROOF.map((p, idx) => (
                <div
                  key={p.source}
                  className="shrink-0 px-2.5 sm:px-3"
                  style={{ width: "var(--cw)" }}
                >
                  <article
                    aria-hidden={idx !== i}
                    className={`l-card flex h-full flex-col rounded-[22px] border l-line p-6 transition-all duration-500 sm:p-8 ${
                      idx === i
                        ? "l-shadow opacity-100"
                        : "opacity-35 sm:scale-[0.94]"
                    }`}
                  >
                    <p className="text-center text-[15px] font-medium leading-[1.6] tracking-[-0.015em] l-1 sm:text-[17px]">
                      &ldquo;{p.quote}&rdquo;
                    </p>

                    <div className="mt-auto pt-7">
                      <div className="l-page flex items-center gap-3 rounded-2xl px-4 py-3">
                        <span className="l-btn-dark flex h-9 w-9 shrink-0 items-center justify-center rounded-full">
                          <svg
                            width="15"
                            height="15"
                            viewBox="0 0 24 24"
                            fill="none"
                            aria-hidden
                          >
                            <path
                              d="M4 7h16M4 12h16M4 17h9"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                            />
                          </svg>
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[13.5px] font-semibold l-1">
                            {p.source}
                          </span>
                          <span className="block truncate text-[12px] l-3">
                            {p.detail}
                          </span>
                        </span>
                        {p.href && (
                          <a
                            href={p.href}
                            target="_blank"
                            rel="noreferrer"
                            className="ml-auto shrink-0 rounded-full border l-line-2 px-3 py-1.5 text-[12px] font-semibold l-1 transition-colors hover:bg-[var(--l-sand)]"
                          >
                            View
                          </a>
                        )}
                      </div>
                    </div>
                  </article>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-10 flex items-center justify-center gap-3">
            <CarouselButton label="Previous" onClick={() => go(-1)} flip />
            <CarouselButton label="Next" onClick={() => go(1)} />
          </div>
        </div>
      </div>
    </section>
  );
}

function CarouselButton({
  label,
  onClick,
  flip = false,
}: {
  label: string;
  onClick: () => void;
  flip?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="l-btn-quiet flex h-11 w-16 items-center justify-center rounded-full"
    >
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden
        className={flip ? "rotate-180" : ""}
      >
        <path
          d="M5 12h14m0 0-5.5-5.5M19 12l-5.5 5.5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

/* ================================================================== *
 * Footer
 * ================================================================== */

const FOOTER_COLUMNS = [
  {
    heading: "Product",
    links: [
      { label: "Capabilities", href: "#capabilities" },
      { label: "Inside the agent", href: "#inside" },
      { label: "How it works", href: "#process" },
      { label: "Proof", href: "#proof" },
    ],
  },
  {
    heading: "Get started",
    links: [
      { label: "Create an account", href: "/register" },
      { label: "Sign in", href: "/login" },
      { label: "Open the app", href: "/sessions" },
    ],
  },
  {
    heading: "Source",
    links: [
      { label: "Durable Agent", href: REPO, external: true },
      { label: "PR #2 · Cyber-UPS", href: "https://github.com/Sompalkar/Cyber-UPS/pull/2", external: true },
    ],
  },
];

function Footer() {
  const { user } = useAuth();
  const year = new Date().getFullYear();

  return (
    <footer className="l-page relative overflow-hidden">
      <div className={`${shell} relative z-[2] pb-52 pt-20 sm:pb-64`}>
        <div className="grid gap-12 lg:grid-cols-[1.1fr_1.4fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <Logo />
              <span className="text-[16px] font-semibold tracking-[-0.03em]">
                Durable Agent
              </span>
            </div>

            <p className="l-h2 l-h2-sm mt-6 max-w-[20ch]">
              A sandbox for the work,{" "}
              <span className="serif">SQLite for the rest.</span>
            </p>

            <div className="mt-7">
              <DarkButton href={user ? "/sessions" : "/register"}>
                {user ? "Open the app" : "Start free"}
              </DarkButton>
            </div>
          </div>

          <div className="grid gap-8 sm:grid-cols-3">
            {FOOTER_COLUMNS.map((col) => (
              <div key={col.heading}>
                <div className="text-[13px] font-semibold l-1">
                  {col.heading}
                </div>
                <ul className="mt-4 space-y-2.5">
                  {col.links.map((l) => (
                    <li key={l.label}>
                      {"external" in l && l.external ? (
                        <a
                          href={l.href}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[13.5px] l-link"
                        >
                          {l.label}
                        </a>
                      ) : (
                        <Link
                          href={l.href}
                          className="text-[13.5px] l-link"
                        >
                          {l.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-16 flex flex-col gap-3 border-t l-line pt-6 text-[12px] l-3 sm:flex-row sm:items-center sm:justify-between">
          <span>© {year} Durable Agent · All rights reserved.</span>
          <span>files · memory · skills · schedule — rows in a database</span>
        </div>
      </div>

      {/* The wordmark, half-buried in the rock. It is drawn first and the rock
          over it, so the basalt actually occludes the letterforms instead of
          tinting them. Decorative — the real name is read twice above. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-48 overflow-hidden sm:h-64">
        <Terrain variant="slab" className="l-grain" />
        {/* Set to run off the bottom edge: the descender line is below the fold,
            so the rock appears to bury the type rather than sit beside it. */}
        <span
          aria-hidden
          className="absolute inset-x-0 -bottom-[0.18em] whitespace-nowrap text-center text-[clamp(3rem,11.5vw,10.5rem)] font-bold leading-[0.78] tracking-[-0.055em] text-white/70 mix-blend-soft-light"
        >
          Durable Agent
        </span>
      </div>
    </footer>
  );
}

/* ================================================================== *
 * Marks and icons
 * ================================================================== */

function Logo() {
  return (
    <span className="l-btn-dark flex h-7 w-7 items-center justify-center rounded-[9px]">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
        <rect x="4" y="5" width="16" height="5" rx="1.5" fill="currentColor" />
        <rect
          x="4"
          y="14"
          width="16"
          height="5"
          rx="1.5"
          fill="currentColor"
          opacity="0.5"
        />
      </svg>
    </span>
  );
}

const stroke = {
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function IconTerminal() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="m5 8 4 4-4 4M12.5 16H19" {...stroke} />
    </svg>
  );
}

function IconBranch() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="6" cy="6" r="2.2" {...stroke} />
      <circle cx="6" cy="18" r="2.2" {...stroke} />
      <circle cx="18" cy="9" r="2.2" {...stroke} />
      <path d="M6 8.2v7.6M8.2 6H14a4 4 0 0 1 4 4v-.8" {...stroke} />
    </svg>
  );
}

function IconLayers() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="m12 4 8 4-8 4-8-4 8-4Z" {...stroke} />
      <path d="m4 13 8 4 8-4" {...stroke} />
    </svg>
  );
}

function IconShield() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 3.5 19 6v5.5c0 4-3 7-7 9-4-2-7-5-7-9V6l7-2.5Z" {...stroke} />
      <path d="m9 12 2 2 4-4" {...stroke} />
    </svg>
  );
}

function IconCode() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="m8.5 8-4 4 4 4M15.5 8l4 4-4 4" {...stroke} />
    </svg>
  );
}

function IconClock() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="8" {...stroke} />
      <path d="M12 7.5V12l3 2" {...stroke} />
    </svg>
  );
}

function IconStack() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="4" y="4.5" width="16" height="5" rx="1.6" {...stroke} />
      <rect x="4" y="14.5" width="16" height="5" rx="1.6" {...stroke} />
      <path d="M8 9.5v5" {...stroke} />
    </svg>
  );
}
