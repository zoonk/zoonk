import "server-only";
import { type Absence, matching, tables } from "@zoonk/db";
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
import { holdPerson } from "../people/enroll";
import { listPersonIds, listWholePerson } from "../people/person-ids";
import { buildCalendar } from "../places/calendar";
import { hasClasses } from "../places/cycle";
import { yearRulesSchema } from "../places/year-schema";
import { type StoryStep, readCase, wasCounted } from "./absence-story";
import { excuseMarks, holdDayRolls } from "./excuse-marks";
import { addToCase, holdAbsence, startCase } from "./hold-absence";

const MAX_WORDS = 1000;
/** The longest said at once. A longer one is a talk with the school. */
const MOST_DAYS = 14;

/** Somebody at school or the family said why already, so a day like that stays as it is. */
const SETTLED: Absence["state"][] = ["closed", "explained"];
/** What a phone call to the office may be about. The rest waits for somebody to read it or find the child. */
const BY_PHONE: Absence["state"][] = ["announced", "asked", ...SETTLED];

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

/** "Until Tuesday" takes back the "until Friday" said before, or nobody would ask about Wednesday. */
async function takeBackAfter({
  db,
  known,
  next,
  personId,
}: Saving & { next: readonly string[] }): Promise<void> {
  const announced = new Set(
    known.filter(({ state }) => state === "announced").map(({ day }) => toIsoDay(day)),
  );

  const kept = next.findIndex((day) => !announced.has(day));
  const takenBack = next.slice(0, kept === -1 ? undefined : kept);

  await db
    .delete(tables.absences)
    .where(matching.absences({ day: { in: takenBack.map((day) => parseIsoDay(day)) }, personId }));
}

/** A day a class counted them as away before this was said keeps that, and what's said is added to it. */
async function saveDays({
  away,
  db,
  known,
  personId,
  step,
}: Saving & { away: readonly string[]; step: StoryStep }): Promise<void> {
  const counted = known.find(({ day, story }) => away.includes(toIsoDay(day)) && wasCounted(story));

  const days = away
    .filter((day) => !counted || day !== toIsoDay(counted.day))
    .map((day) => parseIsoDay(day));

  await db.delete(tables.absences).where(matching.absences({ day: { in: days }, personId }));

  if (days.length > 0) {
    const data = startCase([step]);
    await db.insert(tables.absences).values(days.map((day) => ({ ...data, day, personId })));
  }

  if (counted) {
    const excused = step.choice === "sick" ? await excuseMarks(db, counted) : null;
    const absence = (await holdAbsence(db, counted.id)) ?? counted;
    await addToCase(db, { absence, steps: [excused ? { ...step, excused } : step] });
  }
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
  output: z.object({}),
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
    const next = schoolDays.filter((day) => day > endsOn);

    if (asked.length === 0) {
      return refuse("noClasses");
    }

    // Rolls are held before a child and a child before their cases, as a class's attendance does.
    if (from.getTime() === today.getTime()) {
      await holdDayRolls(db, { day: today, personId });
    }

    await holdPerson(db, personId);

    const known = await db.query.absences.findMany({
      orderBy: { day: "asc" },
      where: { day: { gte: from }, personId },
    });

    const isStaff = actor.audience === "staff";
    const inside = known.filter(({ day }) => day <= to);

    // Asked about already: what a family says now answers that, and what it said on the phone does too.
    if (inside.some(({ state }) => !(isStaff ? BY_PHONE : ["announced"]).includes(state))) {
      return refuse("alreadyAsked");
    }

    // "She'll be out until Friday", when the school already knows about today, is about the days after it.
    const settled = new Set(
      inside.filter(({ state }) => SETTLED.includes(state)).map(({ day }) => toIsoDay(day)),
    );

    const away = asked.filter((day) => !settled.has(day));

    if (away.length === 0) {
      return refuse("alreadyKnown");
    }

    const step: StoryStep = {
      at: now,
      choice: reason,
      personId: actor.personId,
      step: "announced",
      words: words ? seal(words) : null,
    };

    await saveDays({ away, db, known: inside, personId, step });
    await takeBackAfter({ db, known, next, personId });

    const [first] = known;
    const lastKnown = inside.at(-1);

    return {
      after: { endsOn, reason, startsOn, words: step.words ?? null },
      before:
        first && lastKnown
          ? {
              endsOn: toIsoDay(lastKnown.day),
              reason: readCase(lastKnown).reason,
              startsOn: toIsoDay(first.day),
            }
          : null,
      output: {},
    };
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
