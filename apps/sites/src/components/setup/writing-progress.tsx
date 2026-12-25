"use client";

import { ProgressRing } from "@zoonk/learn/_components/progress-ring";
import { useTimeLeft } from "@zoonk/learn/generation/generation-wait";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { useAnimatedProgress } from "@zoonk/ui/hooks/use-animated-progress";
import { MS_PER_SECOND } from "@zoonk/utils/date";

const DONE = 100;

/** How far along something being written is, by how long it usually takes, and what there is so far. */
export function WritingProgress({
  children,
  company,
  now,
  startedAt,
  usualSeconds,
}: {
  /** What's written so far, or what's being written. */
  children?: React.ReactNode;
  company: React.ComponentProps<typeof CompanyMark>;
  /** When the server drew this. */
  now: Date;
  /** An ISO instant. */
  startedAt: string | null;
  usualSeconds: number;
}) {
  const value = useAnimatedProgress({
    active: true,
    estimatedMs: usualSeconds * MS_PER_SECOND,
    now: now.getTime(),
    progress: 0,
    since: startedAt ? Date.parse(startedAt) : undefined,
    target: DONE,
  });

  const timeLeft = useTimeLeft({ done: false, value, weights: [usualSeconds] });

  return (
    <div className="flex items-center gap-4">
      <ProgressRing className="size-18" moving={timeLeft === null} share={value / DONE}>
        <CompanyMark className="size-9" {...company} />
      </ProgressRing>
      <span className="flex min-w-0 flex-col gap-0.5">
        {children && (
          <span className="text-lg leading-snug font-semibold tracking-tight text-balance">
            {children}
          </span>
        )}
        {timeLeft && <span className="text-muted-foreground text-base">{timeLeft.words}</span>}
      </span>
    </div>
  );
}
