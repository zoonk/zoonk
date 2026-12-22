"use client";

import { useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { ACTIVITY_COLOR } from "../_utils/activity-colors";
import { ActivityCanvasLabel, ActivityReadout } from "./activity-canvas";

type Readout = {
  id: string;
  isPrimary: boolean;
  label: string;
  note: string | null;
  tone?: "right" | "wrong" | null;
  states?: readonly string[];
  value: string;
};

export function ActivityOutputReadouts({
  items,
  plotted,
}: {
  items: readonly Readout[];
  plotted: boolean;
}) {
  return (
    <dl
      aria-hidden="true"
      className={cn(
        "grid gap-x-4 gap-y-3",
        plotted
          ? "grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))]"
          : "grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))]",
      )}
      data-slot="activity-output-readouts"
    >
      {items.map((item) => (
        <div className="flex min-w-0 flex-col gap-0.5" key={item.id}>
          <dt>
            <ActivityCanvasLabel className="flex items-start gap-1.5 text-sm wrap-anywhere">
              {item.isPrimary && items.length > 1 && (
                <span className="bg-viz-accent mt-[0.5lh] h-0.5 w-4 shrink-0 -translate-y-1/2 rounded-full" />
              )}
              {item.label}
            </ActivityCanvasLabel>
          </dt>
          <dd className="flex flex-col gap-0.5">
            <ActivityReadout
              className={cn(
                "wrap-anywhere",
                item.states && "grid",
                item.isPrimary && (item.tone ? ACTIVITY_COLOR[item.tone].text : "text-viz-accent"),
              )}
            >
              {item.states ? (
                <>
                  {item.states.map((label) => (
                    <span
                      key={label}
                      aria-hidden="true"
                      className="invisible col-start-1 row-start-1 before:content-[attr(data-label)]"
                      data-label={label}
                    />
                  ))}
                  <span className="col-start-1 row-start-1">{item.value}</span>
                </>
              ) : (
                item.value
              )}
            </ActivityReadout>

            {item.note && (
              <ActivityCanvasLabel className="tabular-nums">{item.note}</ActivityCanvasLabel>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function useReadoutSentences(): (items: readonly Readout[]) => string {
  const t = useExtracted();
  const space = useSentenceSpace();

  return function readoutSentences(items) {
    return items
      .map((item) =>
        item.note
          ? t("{output}: {value}, {note}.", {
              note: item.note,
              output: item.label,
              value: item.value,
            })
          : t("{output}: {value}.", { output: item.label, value: item.value }),
      )
      .join(space);
  };
}
