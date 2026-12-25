import { foundRow, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { byName } from "../people/_utils/by-name";
import { readToday } from "../people/_utils/read-today";

const whoSchema = z.enum(["everyone", "someGroups", "nobody"]);
const MAX_GROUPS = 500;

async function read(db: Pick<CompanyDb, "teamsCompany" | "teamsGroup">) {
  const [{ ownCourses }, groups] = await Promise.all([
    db.query.teamsCompanies.findFirst({ columns: { ownCourses: true } }).then(foundRow),
    db.query.teamsGroups.findMany({ columns: { hasOwnCourses: true, id: true, name: true } }),
  ]);

  return { groups: groups.toSorted(byName), who: ownCourses };
}

function toHistory({ groups, who }: Awaited<ReturnType<typeof read>>) {
  return {
    groups:
      who === "someGroups"
        ? groups.filter(({ hasOwnCourses }) => hasOwnCourses).map(({ name }) => name)
        : [],
    who,
  };
}

/** Who may, never who does. */
export const seeWhoLearnsAlone = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeWhoLearnsAlone",
  needs: "writes",
  output: z.object({
    groups: z.array(z.object({ hasOwnCourses: z.boolean(), id: uuidSchema(), name: z.string() })),
    today: z.date(),
    who: whoSchema,
  }),
  reach: "company",
  run: async ({ db, now }) => {
    const [seen, { today }] = await Promise.all([read(db), readToday(db, now)]);
    return { ...seen, today };
  },
  tool: true,
});

/** Whoever loses it keeps everything they learned, on the free plan everybody has. */
export const changeWhoLearnsAlone = defineTeamsChange({
  input: z.strictObject({
    groupIds: z.array(uuidSchema()).max(MAX_GROUPS).default([]),
    who: whoSchema,
  }),
  name: "changeWhoLearnsAlone",
  needs: "runs",
  output: z.object({ saved: z.literal(true) }),
  reach: "company",
  run: async ({ db }, { groupIds, who }) => {
    const before = await read(db);

    if (who === "someGroups") {
      const picked = new Set(groupIds);

      if (picked.size === 0) {
        return refuse("teamNeeded");
      }

      if (before.groups.filter(({ id }) => picked.has(id)).length !== picked.size) {
        return notThere();
      }

      await db
        .update(tables.teamsGroups)
        .set({ hasOwnCourses: true })
        .where(matching.teamsGroups({ id: { in: [...picked] } }));

      await db
        .update(tables.teamsGroups)
        .set({ hasOwnCourses: false })
        .where(matching.teamsGroups({ id: { notIn: [...picked] } }));
    }

    await db.teamsCompany.updateMany({ data: { ownCourses: who }, where: {} });
    const after = await read(db);

    return { after: toHistory(after), before: toHistory(before), output: { saved: true as const } };
  },
  tool: false,
});
