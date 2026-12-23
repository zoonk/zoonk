import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { refuse } from "../access/teams-answer";
import { oweMessages } from "../messages/owe-message";
import { type OpenedStay, openStay } from "../people/stays";

const MOST_AT_ONCE = 100;

/** `answered`: somebody else said yes or no to all of them a moment ago. */
const personIdsSchema = z.array(uuidSchema()).min(1).max(MOST_AT_ONCE);

/** Who asked to join and waits for a yes. */
export const listWaitingPeople = defineTeamsRead({
  input: z.strictObject({}),
  name: "listWaitingPeople",
  needs: "leads",
  output: z.array(
    z.object({
      askedAt: z.date(),
      group: z.string().nullable(),
      id: uuidSchema(),
      name: z.string(),
    }),
  ),
  reach: "people",
  run: async ({ db }) => {
    const waiting = await db.teamsPerson.findMany({
      include: { groups: { include: { group: { select: { name: true } } }, take: 1 } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: MOST_AT_ONCE,
      where: { approvedAt: null, leftOn: null },
    });

    return waiting.map(({ createdAt, groups, id, name }) => ({
      askedAt: createdAt,
      group: groups[0]?.group.name ?? null,
      id,
      name,
    }));
  },
  tool: false,
});

/** One yes lets several in. Whoever can't come in yet waits for the plan or their first day, and it says how many. */
export const approvePeople = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({ personIds: personIdsSchema }),
  name: "approvePeople",
  needs: "leads",
  output: z.object({ in: z.int().nonnegative(), needsPlan: z.int().nonnegative() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { personIds }) => {
    const approved = await db.teamsPerson.updateManyAndReturn({
      data: { approvedAt: now },
      where: { approvedAt: null, id: { in: personIds }, leftOn: null },
    });

    if (approved.length === 0) {
      return refuse("answered");
    }

    const { organizationId } = actor;

    const opened = await approved.reduce<Promise<[string, OpenedStay][]>>(
      async (earlier, { id: personId }) => [
        ...(await earlier),
        [personId, await openStay(tx, { now, organizationId, personId })],
      ],
      Promise.resolve([]),
    );

    const inside = opened.flatMap(([id, answer]) => (answer === "opened" ? [id] : []));

    await oweMessages(tx, { about: actor.personId, kind: "approved", personIds: inside });

    return {
      aboutId: approved.length === 1 ? approved[0]?.id : null,
      after: { names: approved.map(({ name }) => name) },
      before: null,
      output: {
        in: inside.length,
        needsPlan: opened.filter(([, answer]) => answer === "needsPlan").length,
      },
    };
  },
  tool: false,
});

/** Somebody nobody there knows. Nothing of them stays. */
export const declinePeople = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({ personIds: personIdsSchema }),
  name: "declinePeople",
  needs: "leads",
  output: z.object({ declined: z.int().nonnegative() }),
  reach: "people",
  run: async ({ db }, { personIds }) => {
    const where = { approvedAt: null, id: { in: personIds }, leftOn: null };
    const asked = await db.teamsPerson.findMany({ select: { name: true }, where });

    if (asked.length === 0) {
      return refuse("answered");
    }

    const { count } = await db.teamsPerson.deleteMany({ where });

    return {
      after: null,
      before: { names: asked.map(({ name }) => name) },
      output: { declined: count },
    };
  },
  tool: false,
});
