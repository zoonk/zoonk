import "server-only";
import { type Absence } from "@zoonk/db";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { readSeenDays } from "../attendance/read-seen";
import { type AbsenceCase, getSaidStart, readCase, wasCounted } from "./absence-story";

/** How long somebody who comes later is waited for, once a class counted them as away. */
const LATER_MS = 2 * MS_PER_HOUR;

/** Somebody said they come later, whether ahead of time or when we asked, and no class has them yet. */
export function isAwaited({ reason, state }: Pick<AbsenceCase, "reason" | "state">): boolean {
  return reason === "later" && state !== "alarm";
}

type Asked = { absence: Absence; db: SchoolsDb; school: Pick<SchoolFacts, "timeZone"> };

/** Two hours after a class counted them as away or it was said, or when a class after that one counts them too. */
async function findWaitEnd({ absence, db, school }: Asked): Promise<Date | null> {
  const { day, personId } = absence;
  const { timeZone } = school;
  const seen = await readSeenDays({ day, db, personIds: [personId], timeZone });

  const aways = seen.get(personId)?.aways ?? [];
  const said = readCase(absence).story.findLast(({ choice }) => choice === "later");
  const [first] = aways;
  const last = aways.at(-1);

  if (!first || !last || !said) {
    return null;
  }

  const since = first.takenAt > said.at ? first.takenAt : said.at;

  return last.slot > first.slot && last.takenAt > since
    ? last.takenAt
    : new Date(since.getTime() + LATER_MS);
}

/** When a class had them on an earlier day of what was said about this one. */
async function findReturn({ absence, db }: Asked): Promise<Date | null> {
  const { day, personId } = absence;
  const startsOn = getSaidStart(readCase(absence).story);

  const earlier = startsOn
    ? await db.query.absences.findMany({
        where: { day: { gte: parseIsoDay(startsOn), lt: day }, personId },
      })
    : [];

  const seen = earlier.map((one) => readCase(one)).find(({ isSeen }) => isSeen);
  return seen?.story.findLast(({ step }) => step === "here")?.at ?? null;
}

/**
 * When what was said about a child who isn't there stops being an answer: they were coming later and didn't, or came
 * back before the days somebody named were over. From then on nobody knows where they are. Null while no class
 * counted them as away, and when it goes on being so.
 */
export async function findWhenOutdated(asked: Asked): Promise<Date | null> {
  const known = readCase(asked.absence);

  if (known.isForgotten || !wasCounted(known.story)) {
    return null;
  }

  if (isAwaited(known)) {
    return findWaitEnd(asked);
  }

  return known.state === "announced" ? findReturn(asked) : null;
}
