import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { GIVE_LOT } from "../work/give-lot";
import { giveMissing } from "../work/give-missing";
import { readToday } from "./_utils/read-today";

const BY_NAME = [{ person: { name: "asc" as const } }, { personId: "asc" as const }];

const personIdsSchema = z.array(uuidSchema()).max(GIVE_LOT).default([]);

/**
 * Who's in a team and who leads it. Whoever comes in gets what the team was given and they lack, and whoever goes
 * out keeps what they started.
 */
export const changeGroupPeople = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({
    add: personIdsSchema,
    groupId: uuidSchema(),
    /** Whoever leads it from now on. Left out, nobody changes. */
    leads: z.array(uuidSchema()).max(GIVE_LOT).optional(),
    remove: personIdsSchema,
  }),
  name: "changeGroupPeople",
  needs: "runs",
  output: z.object({ groupId: uuidSchema(), people: z.int().nonnegative() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { add, groupId, leads, remove }) => {
    const [group, asked] = await Promise.all([
      db.teamsGroup.findFirst({
        include: { people: { orderBy: BY_NAME } },
        where: { id: groupId },
      }),
      db.teamsPerson.findMany({
        select: { id: true },
        where: { id: { in: [...add, ...(leads ?? [])] }, leftOn: null },
      }),
    ]);

    const { today } = await readToday(db, now);
    const known = new Set(asked.map(({ id }) => id));

    if (!group || [...add, ...(leads ?? [])].some((id) => !known.has(id))) {
      return notThere();
    }

    await db.teamsGroupPerson.deleteMany({ where: { groupId, personId: { in: remove } } });

    await db.teamsGroupPerson.createMany({
      data: [...known].map((personId) => ({ groupId, joinedOn: today, personId })),
      skipDuplicates: true,
    });

    if (leads) {
      await db.teamsGroupPerson.updateMany({
        data: { leads: false },
        where: { groupId, leads: true, personId: { notIn: leads } },
      });

      await db.teamsGroupPerson.updateMany({
        data: { leads: true },
        where: { groupId, personId: { in: leads } },
      });
    }

    await giveMissing(tx, {
      now,
      organizationId: actor.organizationId,
      personIds: [...known, ...remove],
    });

    const after = await db.teamsGroupPerson.findMany({ orderBy: BY_NAME, where: { groupId } });

    const toFields = (people: typeof after) => ({
      leads: people.filter((person) => person.leads).map(({ personId }) => personId),
      people: people.map(({ personId }) => personId),
    });

    return {
      aboutId: groupId,
      after: toFields(after),
      before: toFields(group.people),
      output: { groupId, people: after.length },
    };
  },
  tool: false,
});
