import "server-only";
import { type Absence, foundRow, matching, tables } from "@zoonk/db";
import { parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay, openOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { seal } from "../access/seal";
import { readSeenDays } from "../attendance/read-seen";
import { startSendingMessages } from "../due/start-due-work";
import { holdPerson } from "../people/enroll";
import { listPersonIds, listWholePerson } from "../people/person-ids";
import { buildCalendar } from "../places/calendar";
import { hasClasses } from "../places/cycle";
import { yearRulesSchema } from "../places/year-schema";
import { type StoryStep, getSaidStart, readCase, readStory, wasCounted } from "./absence-story";
import { holdDayRolls } from "./excuse-marks";
import { addToCase, holdAbsence, startCase } from "./hold-absence";
import { followExcuse, oweWait, oweWords } from "./settle-absence";

const MAX_WORDS = 1000;
/** The longest said at once. A longer one is a talk with the school. */
const MOST_DAYS = 14;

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

/** Every day this child has school, by the year of the class they're in. */
async function listSchoolDays({
  db,
  now,
  personId,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  personId: string;
  school: SchoolFacts;
}): Promise<string[]> {
  const enrollment = await db.query.enrollments.findFirst({
    where: {
      AND: [openOn({ now, schools: [school] })],
      kind: "main",
      personId: { in: await listPersonIds(db, personId) },
    },
    with: { schoolClass: { with: { year: true } } },
  });

  return enrollment
    ? buildCalendar({
        grade: enrollment.gradeKey,
        rules: yearRulesSchema.parse(enrollment.schoolClass.year.rules),
      })
        .filter((day) => hasClasses(day))
        .map(({ date }) => date)
    : [];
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

/**
 * A child won't come, or comes later, said ahead: by their family, or by whoever at the school answered its call. So
 * the class already knows and nobody asks them.
 */
export const announceAbsence = defineSchoolChange({
  area: "attendance",
  audiences: ["family", "staff"],
  input: z.strictObject({
    endsOn: z.iso.date(),
    personId: uuidSchema(),
    reason: z.enum(["later", "other", "sick"]),
    startsOn: z.iso.date(),
    words: z.string().trim().max(MAX_WORDS),
  }),
  isOnPhone: true,
  name: "announceAbsence",
  output: z.object({
    /** `sent` when a class has the child today: a person at school reads it, and it settles nothing until then. */
    next: z.enum(["known", "sent"]),
  }),
  run: async (
    { actor, db, now, school },
    { endsOn, personId: askedId, reason, startsOn, words },
  ) => {
    const today = getSchoolDay({ now, timeZone: school.timeZone });
    const [from, to] = [parseIsoDay(startsOn), parseIsoDay(endsOn)];
    const days = (to.getTime() - from.getTime()) / MS_PER_DAY;

    // Somebody comes later to one day.
    const most = reason === "later" ? 1 : MOST_DAYS;

    if (from < today || days < 0 || days >= most) {
      return refuse("wrongDays");
    }

    const [personId = askedId] = await listWholePerson(db, askedId);
    const schoolDays = await listSchoolDays({ db, now, personId, school });
    const asked = schoolDays.filter((day) => day >= startsOn && day <= endsOn);

    if (asked.length === 0) {
      return refuse("noClasses");
    }

    const isFromToday = from.getTime() === today.getTime();

    // Rolls are held before a child and a child before their cases, as a class's attendance does.
    if (isFromToday) {
      await holdDayRolls(db, { day: today, personId });
    }

    await holdPerson(db, personId);

    const known = await db.query.absences.findMany({
      orderBy: { day: "asc" },
      where: { day: { gte: from }, personId },
    });

    const isStaff = actor.audience === "staff";
    const inside = known.filter(({ day }) => day <= to);

    const step: StoryStep = {
      at: now,
      choice: reason,
      endsOn,
      personId: actor.personId,
      startsOn,
      step: "announced",
      words: words ? seal(words) : null,
    };

    const { timeZone } = school;
    const seenDays = await readSeenDays({ day: today, db, personIds: [personId], timeZone });
    const seen = isFromToday ? seenDays.get(personId) : undefined;
    const [first] = known;
    const lastKnown = inside.at(-1);

    const before =
      first && lastKnown
        ? {
            endsOn: toIsoDay(lastKnown.day),
            reason: readCase(lastKnown).reason,
            startsOn: toIsoDay(first.day),
          }
        : null;

    const after = { endsOn, reason, startsOn, words: step.words ?? null };

    if (seen?.isHere) {
      // Whoever answers the school's phone can see to the attendance first.
      if (isStaff) {
        return refuse("isHere");
      }

      const seenAt = seen.lastSeenAt ?? now;
      await keepWords({ db, known: inside, personId, seenAt, step, today });
      return { after, before, output: { next: "sent" as const } };
    }

    // Asked about already: what a family says now answers that, and what it said on the phone does too.
    if (inside.some(({ state }) => !(isStaff ? BY_PHONE : ["announced"]).includes(state))) {
      return refuse("alreadyAsked");
    }

    // "She'll be out until Friday", when the school already knows about today, is about the days after it.
    const settled = new Set(
      inside.filter((one) => isSettled(one, reason)).map(({ day }) => toIsoDay(day)),
    );

    const away = asked.filter((day) => !settled.has(day));

    if (away.length === 0) {
      return refuse("alreadyKnown");
    }

    const isCounted =
      away[0] === toIsoDay(today) &&
      (Boolean(seen?.isAway) ||
        inside.some(
          ({ day, story }) => day.getTime() === today.getTime() && wasCounted(readStory(story)),
        ));

    if (isCounted) {
      await saveCounted({ db, known: inside, now, personId, step, today });
    }

    await saveDays({ away: isCounted ? away.slice(1) : away, db, personId, step });
    await takeBackAfter({ db, endsOn, known });

    return { after, before, output: { next: "known" as const } };
  },
  // The office hears now that there's something to read.
  starts: ({ output: { next } }) => {
    if (next === "sent") {
      startSendingMessages();
    }
  },
  target: ({ personId }) => ({ personOfSchool: personId }),
});

/**
 * The child comes after all. A class that has already counted them as away today keeps what was said: taking
 * that back would leave a child who isn't there with nobody looking for them.
 */
export const takeBackAbsence = defineSchoolChange({
  area: "attendance",
  audiences: ["family", "staff"],
  input: z.strictObject({ endsOn: z.iso.date(), personId: uuidSchema(), startsOn: z.iso.date() }),
  isOnPhone: true,
  name: "takeBackAbsence",
  output: z.object({}),
  run: async ({ db, now, school }, { endsOn, personId: askedId, startsOn }) => {
    const { timeZone } = school;
    const today = getSchoolDay({ now, timeZone });
    const [personId = askedId] = await listWholePerson(db, askedId);
    await holdPerson(db, personId);

    const seen = await readSeenDays({ day: today, db, personIds: [personId], timeZone });
    const isCounted = Boolean(seen.get(personId)?.isAway);

    await db
      .delete(tables.absences)
      .where(
        matching.absences({
          AND: [{ day: isCounted ? { gt: today } : { gte: today } }],
          day: { gte: parseIsoDay(startsOn), lte: parseIsoDay(endsOn) },
          personId,
          state: "announced",
        }),
      );

    return { after: { takenBack: true }, before: { endsOn, startsOn }, output: {} };
  },
  target: ({ personId }) => ({ personOfSchool: personId }),
});
