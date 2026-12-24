import { MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type PracticeRun, runResultSchema } from "./practice-run";

/** Long enough to have forgotten the words, and not what worked. */
const DAYS_LATER = 3;
const DAYS_WAITING = 14;
const SATURDAY = 6;
const SUNDAY = 0;

type Run = Pick<PracticeRun, "channel" | "createdAt" | "ending" | "result" | "situationId">;

type ComesBack = { day: Date; situationId: string };

function addDays(day: Date, days: number): Date {
  return new Date(day.getTime() + days * MS_PER_DAY);
}

function skipWeekend(day: Date): Date {
  const extra = { [SATURDAY]: 2, [SUNDAY]: 1 }[day.getUTCDay()] ?? 0;
  return addDays(day, extra);
}

/** Said to a model, and not something that hurt them. */
function isRemembered({ channel, ending, result }: Run): boolean {
  return (
    channel !== "colleague" && ending !== "danger" && runResultSchema.parse(result ?? {}).counts
  );
}

/**
 * What somebody practiced comes back once, days later, with somebody new. Practiced again on another day, it
 * already did. Nothing is saved for it: their own runs say it, so deleting them forgets it too.
 */
export function listComingBack(runs: readonly Run[], timeZone: string): ComesBack[] {
  const byOne = Map.groupBy(runs, ({ situationId }) => situationId);
  const toDay = ({ createdAt }: Run) => getDateInTimeZone({ date: createdAt, timeZone });

  return [...byOne].flatMap(([situationId, ofIt]) => {
    const days = ofIt.filter((run) => isRemembered(run)).map((run) => Number(toDay(run)));

    if (!situationId || days.length === 0) {
      return [];
    }

    const first = Math.min(...days);

    return ofIt.some((run) => Number(toDay(run)) > first)
      ? []
      : [{ day: skipWeekend(addDays(new Date(first), DAYS_LATER)), situationId }];
  });
}

/** Those for today. One nobody opened goes quietly after two weeks. */
export function isBack({ day }: ComesBack, today: Date): boolean {
  return day <= today && today < addDays(day, DAYS_WAITING);
}
