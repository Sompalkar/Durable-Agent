"use client";

/**
 * What is left to spend, at the foot of the rail.
 *
 * A bare dollar figure means nothing without knowing what it started as, so
 * this shows the balance against the signup grant. Both numbers come from the
 * account; neither is assumed here, because the grant is deployment
 * configuration and a hardcoded denominator would lie on any other deployment.
 *
 * An account can hold more than its grant — anyone topped up by hand does —
 * and "$9.71 / $2.00" is worse than no fraction at all. Above the grant the
 * ratio is dropped and the balance stands on its own.
 */

import { classNames } from "@/lib/format";
import { useAuth } from "@/lib/useAuth";

/** Below this share of the grant, the bar stops being decoration. */
const LOW = 0.15;

export function CreditsMeter() {
  const { user } = useAuth();
  if (!user) return null;

  const grant = user.creditsGrantUsd;
  const left = Math.max(0, user.creditsUsd);

  // The grant is only a ceiling while the balance is under it.
  const measured = grant > 0 && left <= grant;
  const share = measured ? left / grant : left > 0 ? 1 : 0;
  const low = measured && share <= LOW;

  return (
    <div className="rounded-xl border border-line bg-panel px-2.5 py-2">
      <div className="flex items-baseline gap-2">
        <span className="flex-1 text-[11.5px] font-medium text-ink-soft">
          Agent credits
        </span>
        <span className="font-mono text-[11px] text-ink-faint">
          {measured ? `${formatUsd(left)} / ${formatUsd(grant)}` : formatUsd(left)}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label="Agent credits remaining"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share * 100)}
        className="mt-1.5 h-1 overflow-hidden rounded-full bg-raised"
      >
        <div
          className={classNames(
            "h-full rounded-full transition-[width] duration-500",
            low ? "bg-caution" : "bg-accent",
          )}
          // A sliver rather than nothing while any credit remains: an empty
          // track reads as "out", which is a different and worse state.
          style={{ width: `${Math.max(share * 100, share > 0 ? 3 : 0)}%` }}
        />
      </div>

      {left <= 0 ? (
        <p className="mt-1.5 text-[11px] leading-snug text-ink-faint">
          Out of credits — turns will be refused until this is topped up.
        </p>
      ) : null}
    </div>
  );
}

/** Cents matter here: a balance of $0.76 is a real state to be in. */
function formatUsd(amount: number): string {
  return `$${amount.toFixed(2)}`;
}
