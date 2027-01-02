import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList, defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay, openOn, pickPlacesNow } from "../access/school-day";
import { getFullName } from "../day/shown-name";
import { isForDay, listOpenTalks } from "./hold-talk";

/**
 * What the team left with this person to do about a student they have, and what they promised a student for today or a
 * day that passed. Not why: that stays in the meeting, and whoever wasn't there asks.
 */
export const listMySteps = defineSchoolList({
  area: "notes",
  from: ({ schoolId }) => ({ school: schoolId }),
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "listMySteps",
  output: z.object({
    steps: z.array(
      z.object({ className: z.string(), name: z.string(), personId: z.string(), step: z.string() }),
    ),
  }),
  run: async ({ now, personIds, reach, schools }) => {
    const [{ timeZone } = { timeZone: "UTC" }] = schools;
    const today = getSchoolDay({ now, timeZone });

    const open = await reach.concerns.findMany({
      orderBy: { updatedAt: "asc" },
      where: {
        OR: [{ lookAgainOn: { isNull: true } }, { lookAgainOn: { lte: today } }],
        closedAt: { isNull: true },
        nextStep: { isNotNull: true },
        ownerId: { in: [...personIds] },
      },
    });

    // A step that was done has a day too, when the team asks if it helped.
    const mine = open.filter((one) => one.lookAgainOn === null || isForDay(one));

    const enrollments = await reach.enrollments.findMany({
      where: {
        AND: [openOn({ now, schools })],
        kind: "main",
        personId: { in: mine.map(({ personId }) => personId) },
      },
      with: { person: true, schoolClass: { columns: { name: true } } },
    });

    const here = pickPlacesNow(enrollments, today);

    return {
      steps: here.flatMap(({ person, personId, schoolClass }) => {
        const theirs = mine.filter((concern) => concern.personId === personId);

        return [...new Set(theirs.flatMap(({ nextStep }) => nextStep ?? []))].map((step) => ({
          className: schoolClass.name,
          name: getFullName(person),
          personId,
          step,
        }));
      }),
    };
  },
});

/** The days whoever is asking left to come back to this student. Another's are theirs alone. */
export const seeComeBacks = defineSchoolRead({
  area: "notes",
  input: z.strictObject({ personId: uuidSchema() }),
  name: "seeComeBacks",
  output: z.object({
    /** Only whoever follows students leaves a day. */
    canChange: z.boolean(),
    steps: z.array(z.object({ day: z.iso.date(), step: z.string() })),
    today: z.iso.date(),
  }),
  run: async ({ actor, db, may, now, school }, { personId }) => {
    const open = await listOpenTalks(db, personId);

    return {
      canChange: may("change", "care"),
      steps: open
        .flatMap((one) =>
          one.ownerId === actor.personId && one.lookAgainOn && one.nextStep && isForDay(one)
            ? [{ day: toIsoDay(one.lookAgainOn), step: one.nextStep }]
            : [],
        )
        .toSorted((a, b) => a.day.localeCompare(b.day)),
      today: toIsoDay(getSchoolDay({ now, timeZone: school.timeZone })),
    };
  },
  target: ({ personId }) => ({ person: personId }),
});
