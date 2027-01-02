"use client";

import { LearnLink } from "@zoonk/learn/learn-link";
import { HorizontalScroll } from "@zoonk/ui/components/horizontal-scroll";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useEffect, useRef } from "react";
import { type CircleState, ClassCircle } from "./class-circle";

export type RoadStop = {
  crest?: React.ComponentProps<typeof ClassCircle>["crest"];
  href: string;
  /** On another day, so it stands after a gap. */
  isLater?: boolean;
  key: string;
  name: string;
  /** In place of the name, for one of the subjects of somebody's only class. */
  picture?: React.ReactNode;
  state?: Extract<CircleState, "done" | "now" | "plain" | "untaken">;
  /** Under it: its hour, "now" or a day. */
  when?: string | null;
};

/** From this circle's edge to the next one's, and never under one. */
const LINE_CLASS =
  "after:bg-surface-3 data-past:after:bg-success after:absolute after:start-(--road-circle) after:end-0 after:top-[calc(var(--road-circle)/2)] after:h-0.5 after:-translate-y-1/2 after:forced-color-adjust-none";

/** `line` leads to the next circle, `gap` is before the other days and `end` has nothing after it. */
type After = "end" | "gap" | "line";

const AFTER_CLASS = {
  end: "w-(--road-circle) flex-none",
  gap: "w-[calc(var(--road-circle)+2rem)] flex-none",
  line: cn("min-w-[calc(var(--road-circle)+1rem)] flex-[0_1_9.25rem]", LINE_CLASS),
} as const satisfies Readonly<Record<After, string>>;

function Stop({
  after,
  stop: { crest, href, key, name, picture, state = "plain", when },
}: {
  after: After;
  stop: RoadStop;
}) {
  return (
    <li
      className={cn("relative flex", AFTER_CLASS[after])}
      data-past={state === "done" || undefined}
      data-stop={key}
    >
      <LearnLink
        className="focus-visible:ring-ring/50 press flex w-(--road-circle) flex-col items-center gap-2.5 rounded-xl outline-none select-none focus-visible:ring-[3px]"
        href={href}
      >
        <ClassCircle crest={crest} name={name} size="var(--road-circle)" state={state}>
          {picture}
        </ClassCircle>
        {when && (
          <span
            className={cn(
              "text-muted-foreground font-mono text-xs whitespace-nowrap tabular-nums",
              state === "now" && "text-success-text font-medium",
            )}
          >
            <span className="sr-only">{", "}</span>
            {when}
          </span>
        )}
      </LearnLink>
    </li>
  );
}

function getAfter(stop: RoadStop, next: RoadStop | undefined): After {
  if (!next) {
    return "end";
  }

  return next.isLater && !stop.isLater ? "gap" : "line";
}

/**
 * Somebody's classes as circles on a line, today's first and the others after a gap. One circle says nothing the cover
 * doesn't, so with fewer than two there's no road.
 */
export function DayRoad({ stops }: { stops: readonly RoadStop[] }) {
  const t = useExtracted();
  const ref = useRef<HTMLOListElement>(null);
  const now = stops.find(({ state }) => state === "now")?.key;

  // The road opens on the class that's on, with the one before it in sight.
  useEffect(() => {
    const all = [...(ref.current?.querySelectorAll<HTMLElement>("[data-stop]") ?? [])];
    const stop = all.find((one) => one.dataset.stop === now);
    const before = stop?.previousElementSibling;

    if (before instanceof HTMLElement) {
      const edge = all[0]?.offsetLeft ?? 0;
      ref.current?.parentElement?.scrollTo({ left: before.offsetLeft - edge });
    }
  }, [now]);

  if (stops.length < 2) {
    return null;
  }

  return (
    <nav aria-label={t("Your classes")} className="max-lg:pt-2" data-slot="day-road">
      <HorizontalScroll
        className="[--road-circle:3.25rem] [--scroll-inset:var(--page-gutter)] lg:[--road-circle:4rem]"
        labels={{ left: t("Scroll left"), right: t("Scroll right") }}
      >
        <ol className="flex w-max min-w-full px-(--scroll-inset)" ref={ref}>
          {stops.map((stop, index) => (
            <Stop after={getAfter(stop, stops[index + 1])} key={stop.key} stop={stop} />
          ))}
        </ol>
      </HorizontalScroll>
    </nav>
  );
}
