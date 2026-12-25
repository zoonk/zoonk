import "server-only";
import { matching, tables } from "@zoonk/db";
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
import { type StoryStep, readCase } from "./absence-story";
import { startCase } from "./hold-absence";

const MAX_WORDS = 1000;
/** The longest a family can say ahead by itself. A longer one is a talk with the school. */
const MOST_DAYS = 14;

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

/** A family says ahead that their child won't come, so the class already knows and nobody asks them. */
export const announceAbsence = defineSchoolChange({
  area: "attendance",
  audiences: ["family"],
  input: z.strictObject({
    endsOn: z.iso.date(),
    personId: uuidSchema(),
    reason: z.enum(["other", "sick"]),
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

    if (from < today || days < 0 || days >= MOST_DAYS) {
      return refuse("wrongDays");
    }

    const [personId = askedId] = await listWholePerson(db, askedId);
    const schoolDays = await listSchoolDays({ db, now, personId, school });
    const away = schoolDays.filter((day) => day >= startsOn && day <= endsOn);
    const next = schoolDays.filter((day) => day > endsOn);

    if (away.length === 0) {
      return refuse("noClasses");
    }

    await holdPerson(db, personId);

    const known = await db.query.absences.findMany({
      orderBy: { day: "asc" },
      where: { day: { gte: from }, personId },
    });

    // Asked about already: what they say now answers that.
    if (known.some(({ day, state }) => day <= to && state !== "announced")) {
      return refuse("alreadyAsked");
    }

    // "Until Tuesday" takes back the "until Friday" said before, or nobody would ask about Wednesday.
    const announced = new Set(
      known.filter(({ state }) => state === "announced").map(({ day }) => toIsoDay(day)),
    );

    const kept = next.findIndex((day) => !announced.has(day));
    const takenBack = next.slice(0, kept === -1 ? undefined : kept);

    await db
      .delete(tables.absences)
      .where(
        matching.absences({
          day: { in: [...away, ...takenBack].map((day) => parseIsoDay(day)) },
          personId,
        }),
      );

    const step: StoryStep = {
      at: now,
      choice: reason,
      personId: actor.personId,
      step: "announced",
      words: words ? seal(words) : null,
    };

    const data = startCase([step]);

    if (away.length > 0) {
      await db
        .insert(tables.absences)
        .values(away.map((day) => ({ ...data, day: parseIsoDay(day), personId })));
    }

    const [first] = known;
    const lastKnown = known.findLast(({ day }) => day <= to);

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
  target: ({ personId }) => ({ person: personId }),
});

/**
 * The child comes after all. A class that has already counted them as away today keeps what the family said: taking
 * that back would leave a child who isn't there with nobody looking for them.
 */
export const takeBackAbsence = defineSchoolChange({
  area: "attendance",
  audiences: ["family"],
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
  target: ({ personId }) => ({ person: personId }),
});
