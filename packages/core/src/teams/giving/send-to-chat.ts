import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { z } from "zod";
import { type TeamsChange, defineTeamsChange } from "../access/define-teams-capability";
import { saveTeamsChange } from "../access/run-teams-capability";
import { type TeamsActor } from "../access/teams-actor";
import { refuse, stopWith } from "../access/teams-answer";
import { makeJoinLink } from "../joining/join-links";
import { makeGroup } from "../people/groups";
import { givenThingSchema } from "./_utils/give-contract";
import { give } from "./give";

async function save<Input extends z.ZodObject, Output extends z.ZodType>(
  { actor, tx }: { actor: TeamsActor; tx: TransactionClient },
  capability: TeamsChange<Input, Output>,
  sent: z.input<Input>,
): Promise<z.output<Output>> {
  const saved = await saveTeamsChange(tx, { caller: actor, capability, sent });
  return saved.status === "ready" ? capability.output.parse(saved.data) : stopWith(saved);
}

/**
 * Whoever opens the link and is said yes to gets it. Whoever sends it isn't in that team, so it counts the
 * others. Pressed again, it's given once and there's a new link.
 */
export const sendToChat = defineTeamsChange({
  // Two presses at once would each make the team and give to it.
  changesPeople: true,
  input: z.strictObject({
    by: give.input.shape.by.default(null),
    maxPeople: makeJoinLink.input.shape.maxPeople,
    teamName: z.string(),
    what: givenThingSchema.refine(({ kind }) => kind === "situation" || kind === "training"),
  }),
  name: "sendToChat",
  needs: "runs",
  output: makeJoinLink.output,
  reach: "people",
  run: async ({ actor, db, tx }, { by, maxPeople, teamName, what }) => {
    const [first, second] = await db.query.teamsGroups.findMany({
      limit: 2,
      orderBy: { id: "asc" },
    });

    if (second) {
      return refuse("severalTeams");
    }

    const { id: groupId } = first ?? (await save({ actor, tx }, makeGroup, { name: teamName }));

    // Only what's also for whoever joins reaches the people the link brings.
    const given = await db.query.teamsAssignments.findFirst({
      where: {
        OR: [{ forEveryone: true }, { targets: { groupId } }],
        ...(what.kind === "training" && { trainingId: what.trainingId }),
        ...(what.kind === "situation" && { situationId: what.situationId }),
        kind: what.kind,
        pathId: { isNull: true },
        stoppedAt: { isNull: true },
        whoeverJoins: true,
      },
    });

    if (!given) {
      await save({ actor, tx }, give, {
        by,
        to: { groupIds: [groupId], kind: "some" },
        what,
        whoeverJoins: true,
      });
    }

    const link = await save({ actor, tx }, makeJoinLink, { groupId, maxPeople });
    return { aboutId: link.id, after: null, before: null, output: link };
  },
  tool: false,
});
