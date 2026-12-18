"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type LineStop, StopsLine } from "../_components/stops-line";
import { useTodayScreen } from "./today-context";

export const NEXT_LESSONS: readonly LineStop[] = [
  { kind: "lesson", state: "next" },
  { kind: "lesson", state: "later" },
  { kind: "lesson", state: "later" },
];

/** The goal has lessons left and the next ones aren't outlined: the line Up next waits on. */
export function TodayNextWait({ className }: { className?: string }) {
  const t = useExtracted();
  const { preparing } = useTodayScreen();

  const title = preparing
    ? t("Getting your next lessons ready…")
    : t({
        description:
          "On Today, over the button that makes them ready: the lessons the learner studies next.",
        message: "Your next lessons",
      });

  return (
    <section className={cn("flex min-w-0 flex-col gap-6", className)} data-slot="today-next-wait">
      <div className="flex h-32 items-center">
        <StopsLine
          label={title}
          onward
          state={preparing ? "waiting" : "ready"}
          stops={NEXT_LESSONS}
        />
      </div>
      <h2 className="text-xl font-semibold tracking-tight text-balance" role="status">
        {title}
      </h2>
    </section>
  );
}
