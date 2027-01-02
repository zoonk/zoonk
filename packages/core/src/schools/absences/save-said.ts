import "server-only";
import { type Absence, foundRow, matching, tables } from "@zoonk/db";
import { parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { readSeenDays } from "../attendance/read-seen";
import { type StoryStep, getSaidStart, readCase, readStory, wasCounted } from "./absence-story";
import { addToCase, holdAbsence, startCase } from "./hold-absence";
import { followExcuse, oweWait, oweWords } from "./settle-absence";

/** What a phone call to the office may be about. The rest waits for somebody to read it or find the child. */
const BY_PHONE: Absence["state"][] = ["announced", "asked", "closed", "explained"];

type Reason = "later" | "other" | "sick";

/**
 * Somebody said this already or a person closed it, so a day like that stays as it is. "She's on her way" after "she's
 * sick" is news, and so is "later" said again: they're waited for again.
 */
function isSettled(absence: Absence, said: Reason): boolean {
  const { isForgotten, reason, state } = readCase(absence);
  const isKnown = said !== "later" && (reason === null || reason === said);
  return isForgotten || state === "closed" || (state === "explained" && isKnown);
}

type Saving = { db: SchoolsDb; known: readonly Absence[]; personId: string };

/**
 * "Until Tuesday" takes back the "until Friday" said before, or nobody would ask about Wednesday. Something said of other
 * days, such as a trip that starts tomorrow, stays.
 */
async function takeBackAfter({
  db,
  endsOn,
  known,
}: Pick<Saving, "db" | "known"> & { endsOn: string }): Promise<void> {
  const goes = known.filter(({ day, state, story }) => {
    const startsOn = getSaidStart(readStory(story));
    return state === "announced" && toIsoDay(day) > endsOn && startsOn && startsOn <= endsOn;
  });

  await db
    .delete(tables.absences)
    .where(matching.absences({ id: { in: goes.map(({ id }) => id) } }));
}

/** Today, when a class has counted them as away, keeps that, and what's said is added to it. */
async function saveCounted({
  db,
  known,
  now,
  personId,
  step,
  today,
}: Saving & { now: Date; step: StoryStep; today: Date }): Promise<void> {
  const found = known.find(({ day }) => day.getTime() === today.getTime());
  const away = { at: now, personId: null, step: "away" as const };

  if (!found) {
    const [made] = await db
      .insert(tables.absences)
      .values({ day: today, personId, ...startCase([away, step]) })
      .returning();

    const absence = foundRow(made);
    await oweWait(db, { ...readCase(absence), id: absence.id, now });
    return;
  }

  const absence = (await holdAbsence(db, found.id)) ?? found;
  const answered = await followExcuse({ absence, answered: step, db });
  const steps = wasCounted(readStory(absence.story)) ? [answered] : [away, answered];
  const after = await addToCase(db, { absence, steps });
  await oweWait(db, { ...after, id: absence.id, now });
}

async function saveDays({
  away,
  db,
  personId,
  step,
}: Omit<Saving, "known"> & { away: readonly string[]; step: StoryStep }): Promise<void> {
  const days = away.map((day) => parseIsoDay(day));

  if (days.length > 0) {
    await db.delete(tables.absences).where(matching.absences({ day: { in: days }, personId }));
    const data = startCase([step]);
    await db.insert(tables.absences).values(days.map((day) => ({ ...data, day, personId })));
  }
}

/**
 * A family says their child isn't there, and a class has them in the room. One of the two is wrong, so a person at
 * school reads it, and no day is excused by it.
 */
async function keepWords({
  db,
  known,
  personId,
  seenAt,
  step,
  today,
}: Saving & { seenAt: Date; step: StoryStep; today: Date }): Promise<void> {
  const said = { ...step, isUnread: true };
  const found = known.find(({ day }) => day.getTime() === today.getTime());

  if (found) {
    const absence = (await holdAbsence(db, found.id)) ?? found;
    const { story } = await addToCase(db, { absence, steps: [said] });
    await oweWords(db, { id: absence.id, story });
    return;
  }

  const here = { at: seenAt, personId: null, step: "here" as const };

  const [made] = await db
    .insert(tables.absences)
    .values({ day: today, personId, ...startCase([here, said]) })
    .returning();

  const { id, ...absence } = foundRow(made);
  await oweWords(db, { id, story: readCase(absence).story });
}

type Said = {
  /** The school days it's about. */
  days: readonly string[];
  endsOn: string;
  /** What's known of those days, and `known` of all from the first of them on. */
  inside: readonly Absence[];
  isStaff: boolean;
  known: readonly Absence[];
  reason: Reason;
  step: StoryStep;
};

/**
 * Saves what was said of a child ahead, whose rolls and record the caller holds. `sent` when a class has them today, so
 * a person reads it first and nothing else is saved.
 */
export async function saveSaid({
  db,
  now,
  personId,
  said: { days, endsOn, inside, isStaff, known, reason, step },
  school: { timeZone },
  today,
}: {
  db: SchoolsDb;
  now: Date;
  personId: string;
  said: Said;
  school: Pick<SchoolFacts, "timeZone">;
  today: Date;
}): Promise<"known" | "sent"> {
  const isFromToday = step.startsOn === toIsoDay(today);
  const seenDays = await readSeenDays({ day: today, db, personIds: [personId], timeZone });
  const seen = isFromToday ? seenDays.get(personId) : undefined;

  if (seen?.isHere) {
    // Whoever answers the school's phone can see to the attendance first.
    if (isStaff) {
      return refuse("isHere");
    }

    const seenAt = seen.lastSeenAt ?? now;
    await keepWords({ db, known: inside, personId, seenAt, step, today });
    return "sent";
  }

  // Asked about already: what a family says now answers that, and what it said on the phone does too.
  if (inside.some(({ state }) => !(isStaff ? BY_PHONE : ["announced"]).includes(state))) {
    return refuse("alreadyAsked");
  }

  // "She'll be out until Friday", when the school already knows about today, is about the days after it.
  const settled = new Set(
    inside.filter((one) => isSettled(one, reason)).map(({ day }) => toIsoDay(day)),
  );

  const away = days.filter((day) => !settled.has(day));

  if (away.length === 0) {
    return refuse("alreadyKnown");
  }

  const ofToday = inside.find(({ day }) => day.getTime() === today.getTime());
  const isKnownAway = Boolean(ofToday && wasCounted(readStory(ofToday.story)));
  const isCounted = away[0] === toIsoDay(today) && (Boolean(seen?.isAway) || isKnownAway);

  if (isCounted) {
    await saveCounted({ db, known: inside, now, personId, step, today });
  }

  await saveDays({ away: isCounted ? away.slice(1) : away, db, personId, step });
  await takeBackAfter({ db, endsOn, known });
  return "known";
}
