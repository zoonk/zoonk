import "server-only";
import { DbNull } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { byName } from "../people/_utils/by-name";
import { pickWorkingHours, workingHoursSchema } from "./working-hours";

/** When messages may leave: the company's hours, and the teams that have their own. */
export const seeWorkingHours = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeWorkingHours",
  needs: "runs",
  output: z.object({
    company: workingHoursSchema,
    groups: z.array(
      /** Null: the company's. */
      z.object({ hours: workingHoursSchema.nullable(), id: uuidSchema(), name: z.string() }),
    ),
    /** The day it is where the company is, for the months of its payroll file. */
    today: z.date(),
  }),
  reach: "company",
  run: async ({ db, now }) => {
    const [company, groups] = await Promise.all([
      db.teamsCompany.findFirstOrThrow({ select: { timeZone: true, workingHours: true } }),
      db.teamsGroup.findMany(),
    ]);

    return {
      company: pickWorkingHours([company.workingHours]),
      groups: groups
        .toSorted(byName)
        .map(({ id, name, workingHours }) => ({
          hours: workingHoursSchema.safeParse(workingHours).data ?? null,
          id,
          name,
        })),
      today: getDateInTimeZone({ date: now, timeZone: company.timeZone }),
    };
  },
  tool: false,
});

/** Of one team, or of the company when `groupId` is null. A team with no hours of its own follows the company's. */
export const changeWorkingHours = defineTeamsChange({
  input: z.strictObject({ groupId: uuidSchema().nullable(), hours: workingHoursSchema.nullable() }),
  name: "changeWorkingHours",
  needs: "runs",
  output: z.object({ hours: workingHoursSchema.nullable() }),
  reach: "company",
  run: async ({ db }, { groupId, hours }) => {
    const data = { workingHours: hours ?? DbNull };
    const group = groupId ? await db.teamsGroup.findFirst({ where: { id: groupId } }) : null;

    if (groupId && !group) {
      return notThere();
    }

    const { workingHours } =
      group ?? (await db.teamsCompany.findFirstOrThrow({ select: { workingHours: true } }));

    await (groupId
      ? db.teamsGroup.updateMany({ data, where: { id: groupId } })
      : db.teamsCompany.updateMany({ data, where: {} }));

    return {
      aboutId: groupId,
      after: { hours },
      before: { hours: workingHoursSchema.safeParse(workingHours).data ?? null },
      output: { hours },
    };
  },
  tool: false,
});
