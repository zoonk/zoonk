import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { z } from "zod";
import {
  type TeamsChange,
  defineTeamsChange,
  defineTeamsRead,
} from "../access/define-teams-capability";
import { saveTeamsChange } from "../access/run-teams-capability";
import { type TeamsActor } from "../access/teams-actor";
import { refuse, stopWith } from "../access/teams-answer";
import { makeJoinLink } from "../joining/join-links";
import { WORKS_THERE } from "../people/_utils/find-by-name";
import { makeGroup } from "../people/groups";
import { givenThingSchema } from "./_utils/give-contract";
import { give } from "./give";

/**
 * Whether what somebody gives goes to a group chat by link: nobody else works there yet, and there's no second
 * team to choose from. Otherwise Give asks who gets it.
 */
export const seeChat = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeChat",
  needs: "runs",
  output: z.object({ isOpen: z.boolean() }),
  reach: "people",
  run: async ({ actor, db }) => {
    const [others, groups] = await Promise.all([
      db.teamsPerson.count({ where: { ...WORKS_THERE, id: { not: actor.personId } } }),
      db.teamsGroup.count(),
    ]);

    return { isOpen: others === 0 && groups < 2 };
  },
  tool: false,
});

/** One of the company's other changes inside this write, with its own line in the history. */
async function save<Input extends z.ZodObject, Output extends z.ZodType>(
  { actor, tx }: { actor: TeamsActor; tx: TransactionClient },
  capability: TeamsChange<Input, Output>,
  sent: z.input<Input>,
): Promise<z.output<Output>> {
  const saved = await saveTeamsChange(tx, { caller: actor, capability, sent });
  return saved.status === "ready" ? capability.output.parse(saved.data) : stopWith(saved);
}

/**
 * Gives something to the one team of a small company and answers with a link to it. Whoever opens the link and is
 * said yes to gets it, and whoever sends it isn't in that team, so it counts the others. Pressed again, it's given
 * once and there's a new link.
 */
export const sendToChat = defineTeamsChange({
  // Two presses at once would each make the team and give to it.
  changesPeople: true,
  input: z.strictObject({
    maxPeople: makeJoinLink.input.shape.maxPeople,
    /** What the team is called when there's none yet, in the page's language. */
    teamName: z.string(),
    what: givenThingSchema.refine(({ kind }) => kind === "situation" || kind === "training"),
  }),
  name: "sendToChat",
  needs: "runs",
  output: makeJoinLink.output,
  reach: "people",
  run: async ({ actor, db, tx }, { maxPeople, teamName, what }) => {
    const [first, second] = await db.teamsGroup.findMany({ take: 2 });

    if (second) {
      return refuse("severalTeams");
    }

    const { id: groupId } = first ?? (await save({ actor, tx }, makeGroup, { name: teamName }));

    // Only what's also for whoever joins reaches the people the link brings.
    const given = await db.teamsAssignment.findFirst({
      where: {
        OR: [{ forEveryone: true }, { targets: { some: { groupId } } }],
        ...(what.kind === "training" && { trainingId: what.trainingId }),
        ...(what.kind === "situation" && { situationId: what.situationId }),
        kind: what.kind,
        pathId: null,
        stoppedAt: null,
        whoeverJoins: true,
      },
    });

    if (!given) {
      await save({ actor, tx }, give, {
        by: null,
        everyMonths: null,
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
