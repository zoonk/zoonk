import { MS_PER_MINUTE, MS_PER_SECOND } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const MAX_LESSON_MS = 30 * MS_PER_MINUTE;
const MAX_READING_MS = 10 * MS_PER_MINUTE;

export const focusTimingSchema = z.object({
  activeAt: z.iso.datetime().nullable(),
  clock: z
    .object({ id: uuidSchema(), runId: uuidSchema(), sequence: z.int().nonnegative() })
    .nullable()
    .optional(),
  elapsedMs: z.number().nonnegative(),
  longIntervals: z.array(z.object({ end: z.number(), start: z.number() })).optional(),
  recordedMs: z.number().nonnegative().optional(),
});

export type FocusTiming = z.infer<typeof focusTimingSchema>;

/** Retain only intervals long enough to need the lesson's answer timestamps at settlement. */
export function pauseTiming({
  timing,
  now,
  lesson,
}: {
  timing: FocusTiming;
  now: Date;
  lesson: boolean;
}): FocusTiming {
  if (!timing.activeAt) {
    return timing;
  }

  const start = Date.parse(timing.activeAt);
  const end = now.getTime();
  const elapsed = Math.max(0, end - start);

  return {
    ...timing,
    activeAt: null,
    elapsedMs: timing.elapsedMs + elapsed,
    ...(lesson &&
      elapsed > MAX_READING_MS && {
        longIntervals: [...(timing.longIntervals ?? []), { end, start }],
      }),
  };
}

type Answer = { answeredAt: Date };

/** A missed pause or an unattended foreground tab leaves a gap between otherwise active stretches. */
function idleTime({
  answers,
  start,
  end,
}: {
  answers: readonly Answer[];
  start: number;
  end: number;
}) {
  const times = [
    start,
    ...answers
      .map(({ answeredAt }) => answeredAt.getTime())
      .filter((time) => time > start && time < end),
    end,
  ];

  return times.reduce((idle, time, index) => {
    const gap = time - (times[index - 1] ?? time);
    return gap > MAX_READING_MS ? idle + gap : idle;
  }, 0);
}

export function getCappedLessonDurationSeconds({
  answers,
  timing,
}: {
  answers: readonly Answer[];
  timing: FocusTiming;
}) {
  const idle =
    timing.longIntervals?.reduce((sum, interval) => sum + idleTime({ answers, ...interval }), 0) ??
    0;

  const elapsed = Math.min(MAX_LESSON_MS, timing.elapsedMs - idle);
  const recorded = timing.recordedMs ?? 0;
  return Math.max(0, Math.floor(elapsed / MS_PER_SECOND) - Math.floor(recorded / MS_PER_SECOND));
}
