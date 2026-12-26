import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { byName } from "../people/_utils/by-name";
import { changeHours } from "./owe-message";
import { pickWorkingHours, workingHoursSchema } from "./working-hours";

export const seeWorkingHours = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeWorkingHours",
  needs: "runs",
  output: z.object({
    company: workingHoursSchema,
    groups: z.array(
      z.object({ hours: workingHoursSchema.nullable(), id: uuidSchema(), name: z.string() }),
    ),
  }),
  reach: "company",
  run: async ({ db }) => {
    const [company, groups] = await Promise.all([
      db.query.teamsCompanies.findFirst({ columns: { workingHours: true } }).then(foundRow),
      db.query.teamsGroups.findMany(),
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
    };
  },
  tool: false,
});

export const changeWorkingHours = defineTeamsChange({
  input: z.strictObject({ groupId: uuidSchema().nullable(), hours: workingHoursSchema.nullable() }),
  name: "changeWorkingHours",
  needs: "runs",
  output: z.object({ hours: workingHoursSchema.nullable() }),
  reach: "company",
  run: async ({ actor: { organizationId }, db, now, tx }, { groupId, hours }) => {
    const group = groupId ? await db.query.teamsGroups.findFirst({ where: { id: groupId } }) : null;

    if (groupId && !group) {
      return notThere();
    }

    const { workingHours } =
      group ??
      foundRow(await db.query.teamsCompanies.findFirst({ columns: { workingHours: true } }));

    await changeHours(tx, {
      now,
      organizationId,
      save: () =>
        groupId
          ? db
              .update(tables.teamsGroups)
              .set({ workingHours: hours })
              .where(eq(tables.teamsGroups.id, groupId))
          : db.update(tables.teamsCompanies).set({ workingHours: hours }),
    });

    return {
      aboutId: groupId,
      after: { hours },
      before: { hours: workingHoursSchema.safeParse(workingHours).data ?? null },
      output: { hours },
    };
  },
  tool: false,
});
