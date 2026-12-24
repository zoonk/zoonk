"use client";

import { ProgressRing } from "@zoonk/learn/_components/progress-ring";
import { useTimeLeft } from "@zoonk/learn/generation/generation-wait";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { useAnimatedProgress } from "@zoonk/ui/hooks/use-animated-progress";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { useExtracted } from "next-intl";

/** Between what four real companies took: 62, 87, 134 and 135 seconds (24 Dec 2026). */
const USUAL_SECONDS = 110;
const DONE = 100;

/** How far along the writing is: nothing shows for over a minute, then every course comes at once. */
export function WritingProgress({
  company,
  courses,
  now,
  startedAt,
}: {
  company: React.ComponentProps<typeof CompanyMark>;
  courses: number;
  /** When the server drew this. */
  now: Date;
  /** An ISO instant. */
  startedAt: string | null;
}) {
  const t = useExtracted();

  const value = useAnimatedProgress({
    active: true,
    estimatedMs: USUAL_SECONDS * MS_PER_SECOND,
    now: now.getTime(),
    progress: 0,
    since: startedAt ? Date.parse(startedAt) : undefined,
    target: DONE,
  });

  const timeLeft = useTimeLeft({ done: false, value, weights: [USUAL_SECONDS] });

  const count =
    courses > 0 &&
    t({
      description: "How many courses of a company's academy are written so far.",
      message: "{count, plural, one {# course} other {# courses}}",
      values: { count: courses },
    });

  return (
    <div className="flex items-center gap-4">
      <ProgressRing className="size-18" moving={timeLeft === null} share={value / DONE}>
        <CompanyMark className="size-9" {...company} />
      </ProgressRing>
      <span className="flex min-w-0 flex-col">
        {count && <span className="text-lg font-semibold tracking-tight">{count}</span>}
        {timeLeft && <span className="text-muted-foreground text-base">{timeLeft}</span>}
      </span>
    </div>
  );
}
