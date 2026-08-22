"use client";

/**
 * How hard the model thinks per step.
 *
 * Its own control rather than a footnote under the model list. Effort is the
 * dial people actually move between turns — low while building, high when
 * something is genuinely stuck — and it deserves to be one click away rather
 * than at the bottom of a scrolling menu about something else.
 *
 * The bars on the chip are the point: five levels read as a level, where the
 * word "xhigh" on its own does not tell you where it sits in the range.
 */

import { classNames } from "@/lib/format";
import { PickerHeading, PickerNote, PickerOption, PickerPopover } from "./PickerPopover";

/**
 * What each level actually costs you, in one line.
 *
 * Keyed by the values the API sends. Anything unrecognised still renders — it
 * simply arrives without a description rather than disappearing.
 */
const BLURBS: Record<string, string> = {
  low: "Least deliberation per step. Fastest and cheapest — start here.",
  medium: "A middle setting. Reasonable on most work.",
  high: "More deliberation per step, for work that keeps going wrong.",
  xhigh: "Slower and more thorough. Noticeably more expensive.",
  max: "As much thinking as the model will do. Save it for something hard.",
};

export function EffortPicker({
  efforts,
  effort,
  disabled,
  onChange,
}: {
  efforts: string[];
  effort: string;
  disabled: boolean;
  onChange: (next: { effort: string }) => void;
}) {
  const position = Math.max(0, efforts.indexOf(effort));

  return (
    <PickerPopover
      label="Effort"
      disabled={disabled}
      width="17rem"
      leading={<EffortBars filled={position + 1} total={efforts.length || 1} />}
      summary={<span className="capitalize">{effort}</span>}
    >
      {(close) => (
        <div role="listbox" aria-label="Effort">
          <PickerHeading>Effort</PickerHeading>
          {efforts.map((level, index) => (
            <PickerOption
              key={level}
              selected={level === effort}
              onSelect={() => {
                onChange({ effort: level });
                close();
              }}
            >
              <span className="flex items-center gap-2">
                <EffortBars filled={index + 1} total={efforts.length} />
                <span className="text-[13px] font-medium capitalize text-ink">{level}</span>
              </span>
              {BLURBS[level] ? (
                <span className="mt-0.5 block text-[11px] leading-snug text-ink-faint">
                  {BLURBS[level]}
                </span>
              ) : null}
            </PickerOption>
          ))}
          <PickerNote>
            Effort multiplies across every step of a turn, not just the first.
          </PickerNote>
        </div>
      )}
    </PickerPopover>
  );
}

/** A five-bar level meter, so a setting reads as a position in a range. */
function EffortBars({ filled, total }: { filled: number; total: number }) {
  return (
    <span className="flex shrink-0 items-end gap-[2px]" aria-hidden>
      {Array.from({ length: total }, (_, index) => (
        <span
          key={index}
          className={classNames(
            "w-[2.5px] rounded-[1px]",
            index < filled ? "bg-accent" : "bg-line-strong",
          )}
          // Stepped heights, so the meter reads as a ramp rather than a row.
          style={{ height: `${4 + index * 1.75}px` }}
        />
      ))}
    </span>
  );
}
