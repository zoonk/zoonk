import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { getSchoolDay, openOn, pickPlacesNow } from "../access/school-day";
import { getFullName } from "../day/shown-name";

/**
 * What the team left with this person to do about a student they have. Not why: that stays in the meeting, and
 * whoever wasn't there asks.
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
    const mine = await reach.concerns.findMany({
      orderBy: { updatedAt: "asc" },
      where: {
        closedAt: { isNull: true },
        lookAgainOn: { isNull: true },
        nextStep: { isNotNull: true },
        ownerId: { in: [...personIds] },
      },
    });

    const enrollments = await reach.enrollments.findMany({
      where: {
        AND: [openOn({ now, schools })],
        kind: "main",
        personId: { in: mine.map(({ personId }) => personId) },
      },
      with: { person: true, schoolClass: { columns: { name: true } } },
    });

    const [{ timeZone } = { timeZone: "UTC" }] = schools;
    const here = pickPlacesNow(enrollments, getSchoolDay({ now, timeZone }));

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
