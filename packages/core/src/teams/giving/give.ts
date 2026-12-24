import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CompanyDb } from "../access/company-db";
import { type HistoryFields, defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { hasLivePlan } from "../has-live-plan";
import { getEdition } from "../trainings/get-edition";
import { findGivingProblem } from "../trainings/whats-left";
import {
  type GivenThing,
  everyMonthsSchema,
  givenBySchema,
  givenThingSchema,
  givenToSchema,
} from "./_utils/give-contract";
import { isTested } from "./_utils/is-tested";
import { checkTargets } from "./_utils/reach-people";
import { countWhoWorksThere, giveOut } from "./give-out";

type Checking = { db: CompanyDb; organizationId: string; tx: TransactionClient };

/** What somebody may give is ready: somebody said yes to it, and there's something to open. */
export async function readThing(
  { db, organizationId, tx }: Checking,
  thing: GivenThing,
): Promise<{ row: object; title: string | null }> {
  if (thing.kind === "training") {
    const { trainingId } = thing;

    const training = await db.teamsTraining.findFirst({
      include: { editions: { select: { id: true } }, situation: true },
      where: { id: trainingId },
    });

    if (!training) {
      return notThere();
    }

    const problem = await findGivingProblem(tx, { organizationId, trainingId });

    if (problem) {
      return refuse(problem);
    }

    // A document people sign has no lessons to open.
    const isDocument = training.editions.length === 0 && training.policyHash && !training.cardId;

    if (!isDocument && !(await getEdition({ language: null, organizationId, trainingId }, tx))) {
      return refuse("notReady");
    }

    return training.situation && !isTested(training.situation)
      ? refuse("notTested")
      : { row: { trainingId }, title: training.title };
  }

  if (thing.kind === "situation") {
    const { situationId } = thing;
    const situation = await db.teamsSituation.findFirst({ where: { id: situationId } });

    if (!situation) {
      return notThere();
    }

    if (!isTested(situation)) {
      return refuse("notTested");
    }

    return situation.state === "ready"
      ? { row: { situationId }, title: situation.title }
      : refuse("notReady");
  }

  if (thing.kind === "language") {
    return { row: { language: thing.language }, title: thing.language };
  }

  if (thing.kind === "task" && thing.checkerId) {
    const checker = await db.names.findFirst({ where: { id: thing.checkerId } });

    return checker
      ? { row: { checkerId: checker.id, words: thing.words }, title: thing.words }
      : notThere();
  }

  return { row: { words: thing.words }, title: thing.words };
}

/** Somebody alone gives to themselves for free. The second person needs a plan. */
export async function checkPlan({ organizationId, tx }: Checking): Promise<void> {
  const people = await countWhoWorksThere(tx, { organizationId });

  if (people > 1 && !(await hasLivePlan(organizationId, { db: tx }))) {
    refuse("noPlan");
  }
}

/**
 * Gives one thing to everybody, to teams or to people, from now on or once. Whoever did this version already
 * doesn't get it again, and whoever has it open keeps one, by the sooner day.
 */
export const give = defineTeamsChange({
  input: z.strictObject({
    by: givenBySchema,
    everyMonths: everyMonthsSchema,
    /** Asks each person to show one practice, which they pick. */
    showOne: z.boolean().default(false),
    to: givenToSchema,
    what: givenThingSchema,
    whoeverJoins: z.boolean(),
  }),
  name: "give",
  needs: "leads",
  output: z.object({
    assignmentId: uuidSchema(),
    /** Too many for one write: they get it in the next minutes. */
    isGoing: z.boolean(),
    people: z.int(),
  }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { by, everyMonths, showOne, to, what, whoeverJoins }) => {
    const { organizationId, personId, userId } = actor;
    const checking = { db, organizationId, tx };
    await checkTargets({ actor, db }, to);
    await checkPlan(checking);

    const [{ row, title }, { timeZone }] = await Promise.all([
      readThing(checking, what),
      db.teamsCompany.findFirstOrThrow({ select: { timeZone: true } }),
    ]);

    const dueOn = by?.kind === "day" ? new Date(by.day) : null;

    if (dueOn && dueOn < getDateInTimeZone({ date: now, timeZone })) {
      return refuse("dayPassed");
    }

    const assignment = await db.teamsAssignment.create({
      data: {
        ...row,
        dueInDays: by?.kind === "daysIn" ? by.days : null,
        dueOn,
        everyMonths,
        forEveryone: to.kind === "everyone",
        givenById: personId,
        kind: what.kind,
        showOne,
        whoeverJoins,
      },
    });

    if (to.kind === "some") {
      await db.teamsAssignmentTarget.createMany({
        data: [
          ...to.groupIds.map((groupId) => ({ assignmentId: assignment.id, groupId })),
          ...to.personIds.map((id) => ({ assignmentId: assignment.id, personId: id })),
        ],
        skipDuplicates: true,
      });
    }

    const given = await giveOut(tx, { assignmentId: assignment.id, now, organizationId, userId });

    const after: HistoryFields = {
      by: by?.kind === "day" ? by.day : (by?.days ?? null),
      everyMonths,
      kind: what.kind,
      people: given.people,
      title,
    };

    return {
      aboutId: assignment.id,
      after,
      before: null,
      output: { assignmentId: assignment.id, ...given },
    };
  },
  tool: false,
});
