"use client";

/**
 * Which model the session runs on.
 *
 * Shows the price of what you are about to run before you run it. The whole
 * reason this exists is that an agentic loop multiplies every turn, so the
 * difference between Haiku and Opus is not 5x on paper — it is 5x on every
 * iteration of every turn, and that adds up while you are still debugging.
 *
 * Effort used to share this menu. It is a separate control now: they are
 * separate decisions, and stacking them made one panel long enough to scroll
 * past the thing you came to change.
 */

import { classNames } from "@/lib/format";
import type { ModelOption } from "@/lib/types";
import { PickerHeading, PickerOption, PickerPopover } from "./PickerPopover";

const TIER_TONE: Record<ModelOption["tier"], string> = {
  cheapest: "text-positive",
  balanced: "text-info",
  "most capable": "text-accent",
};

const TIER_DOT: Record<ModelOption["tier"], string> = {
  cheapest: "bg-positive",
  balanced: "bg-info",
  "most capable": "bg-accent",
};

/**
 * Routing, offered as if it were a model.
 *
 * It is a strategy, not a model — but from the picker's point of view it is
 * simply another thing a session can run on, and describing it as a separate
 * concept would make the control harder to use, not more honest.
 */
const AUTO: ModelOption = {
  id: "auto",
  label: "Auto",
  blurb: "Starts on Haiku and moves up only when a step actually fails.",
  inputPerMTok: 1,
  outputPerMTok: 5,
  tier: "cheapest",
};

export function ModelPicker({
  models,
  model,
  disabled,
  onChange,
}: {
  models: ModelOption[];
  model: string;
  disabled: boolean;
  onChange: (next: { model: string }) => void;
}) {
  const options = [AUTO, ...models];
  const current = options.find((option) => option.id === model);

  return (
    <PickerPopover
      label="Model"
      disabled={disabled}
      width="19.5rem"
      leading={
        <span
          className={classNames(
            "h-1.5 w-1.5 shrink-0 rounded-full",
            current ? TIER_DOT[current.tier] : "bg-ink-faint",
          )}
        />
      }
      summary={current?.label ?? model}
    >
      {(close) => (
        <div role="listbox" aria-label="Model">
          <PickerHeading>Model</PickerHeading>
          {options.map((option) => (
            <PickerOption
              key={option.id}
              selected={option.id === model}
              onSelect={() => {
                onChange({ model: option.id });
                close();
              }}
            >
              <span className="flex items-center gap-2">
                <span className="text-[13px] font-medium text-ink">{option.label}</span>
                <span
                  className={classNames("text-[10px] font-medium", TIER_TONE[option.tier])}
                >
                  {option.tier}
                </span>
              </span>
              <span className="mt-0.5 block text-[11px] leading-snug text-ink-faint">
                {option.blurb}
              </span>
              <span className="mt-1 block font-mono text-[10px] text-ink-faint">
                ${option.inputPerMTok}/M in · ${option.outputPerMTok}/M out
              </span>
            </PickerOption>
          ))}
        </div>
      )}
    </PickerPopover>
  );
}
