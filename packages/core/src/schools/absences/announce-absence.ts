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
import { startSendingMessages } from "../due/start-due-work";
import { holdPerson } from "../people/enroll";
import { listPersonIds, listWholePerson } from "../people/person-ids";
import { buildCalendar } from "../places/calendar";
import { hasClasses } from "../places/cycle";
import { yearRulesSchema } from "../places/year-schema";
import { type StoryStep, readCase } from "./absence-story";
import { holdDayRolls } from "./excuse-marks";
import { saveSaid } from "./save-said";

const MAX_WORDS = 1000;
/** The longest said at once. A longer one is a talk with the school. */
const MOST_DAYS = 14;

/** Every day this child has school, by the year of each class they have: next year's may be open beside this one. */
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
  const enrollments = await db.query.enrollments.findMany({
    where: {
      AND: [openOn({ now, schools: [school] })],
      kind: "main",
      personId: { in: await listPersonIds(db, personId) },
    },
    with: { schoolClass: { with: { year: true } } },
  });

  const days = enrollments.flatMap(({ gradeKey: grade, schoolClass }) =>
    buildCalendar({ grade, rules: yearRulesSchema.parse(schoolClass.year.rules) })
      .filter((day) => hasClasses(day))
      .map(({ date }) => date),
  );

  return [...new Set(days)].toSorted();
}

/** What was known of these days, for the history. */
function readBefore({ inside, known }: { inside: readonly Absence[]; known: readonly Absence[] }) {
  const [first] = known;
  const last = inside.at(-1);

  return first && last
    ? { endsOn: toIsoDay(last.day), reason: readCase(last).reason, startsOn: toIsoDay(first.day) }
    : null;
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

    // Rolls are held before a child and a child before their cases, as a class's attendance does.
    if (from.getTime() === today.getTime()) {
      await holdDayRolls(db, { day: today, personId });
    }

    await holdPerson(db, personId);

    const known = await db.query.absences.findMany({
      orderBy: { day: "asc" },
      where: { day: { gte: from }, personId },
    });

    const step: StoryStep = {
      at: now,
      choice: reason,
      endsOn,
      personId: actor.personId,
      startsOn,
      step: "announced",
      words: words ? seal(words) : null,
    };

    const inside = known.filter(({ day }) => day <= to);
    const isStaff = actor.audience === "staff";
    const said = { days: asked, endsOn, inside, isStaff, known, reason, step };

    return {
      after: { endsOn, reason, startsOn, words: step.words ?? null },
      before: readBefore({ inside, known }),
      output: { next: await saveSaid({ db, now, personId, said, school, today }) },
    };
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
