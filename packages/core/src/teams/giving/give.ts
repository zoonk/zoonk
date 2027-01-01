import "server-only";
import { type TransactionClient, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CompanyDb, type PeopleDb } from "../access/company-db";
import { type HistoryFields, defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { hasLivePlan } from "../has-live-plan";
import { type Ticked, saySaidGroups, tickedSchema } from "../required/_utils/said-groups";
import { getEdition } from "../trainings/get-edition";
import { findGivingProblem, isCatalogCourse } from "../trainings/whats-left";
import { lockPeople } from "../work/_utils/lock-people";
import { askForLaws } from "../writing/ask-for-law";
import { isOurLaw } from "../writing/law-courses";
import {
  type GivenThing,
  type GivenTo,
  everyMonthsSchema,
  givenBySchema,
  givenThingSchema,
  givenToSchema,
  toDueColumns,
  toHistoryBy,
} from "./_utils/give-contract";
import { findGivenLaw, readRule } from "./_utils/law-giving";
import { checkTargets, reachedWhere } from "./_utils/reach-people";
import { findNamed, nameSome } from "./_utils/read-giving";
import { checkDay } from "./change-day";
import { countWhoWorksThere, giveOut } from "./give-out";

type Checking = { db: CompanyDb; organizationId: string; tx: TransactionClient };

export async function readThing(
  { db, organizationId, tx }: Checking,
  thing: GivenThing,
): Promise<{ row: object; title: string | null }> {
  if (thing.kind === "training") {
    const { trainingId } = thing;

    const training = await db.query.teamsTrainings.findFirst({
      where: { id: trainingId },
      with: { editions: { columns: { id: true } }, situation: true },
    });

    if (!training) {
      return notThere();
    }

    const problem = await findGivingProblem(tx, { organizationId, trainingId });

    if (problem) {
      return refuse(problem);
    }

    const isDocument = training.editions.length === 0 && training.policyHash && !training.cardId;

    if (
      !isDocument &&
      !(await isOurLaw(tx, { organizationId, trainingId })) &&
      !(await getEdition({ language: null, organizationId, trainingId }, tx)) &&
      !(await isCatalogCourse(tx, { organizationId, trainingId }))
    ) {
      return refuse("notReady");
    }

    return training.situation && training.situation.state !== "ready"
      ? refuse("notTested")
      : { row: { trainingId }, title: training.title };
  }

  if (thing.kind === "situation") {
    const { situationId } = thing;
    const situation = await db.query.teamsSituations.findFirst({ where: { id: situationId } });

    if (!situation) {
      return notThere();
    }

    return situation.state === "ready"
      ? { row: { situationId }, title: situation.title }
      : refuse("notTested");
  }

  if (thing.kind === "language") {
    return { row: { language: thing.language }, title: thing.language };
  }

  if (thing.kind === "task" && thing.checkerId) {
    const { checkerId, words } = thing;

    return (await db.workThere([checkerId]))
      ? { row: { checkerId, words }, title: words }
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

/** Before they get it, whoever it goes to is who the company says they are. */
async function sayWhoTheyAre(
  { db, organizationId, tx }: Checking & { db: PeopleDb },
  { ticked, to, what }: { ticked: Ticked; to: GivenTo; what: GivenThing },
): Promise<void> {
  const law = await findGivenLaw(db, "trainingId" in what ? what : {});

  const people = await db.query.teamsPeople.findMany({
    columns: { id: true },
    where: {
      OR: [reachedWhere(to), ...(to.kind === "some" ? [{ id: { in: to.personIds } }] : [])],
    },
  });

  const personIds = people.map(({ id }) => id);
  await lockPeople(tx, { organizationId, personIds });
  await saySaidGroups(db, { law, personIds, ticked });
}

/**
 * Whoever did this version already doesn't get it again, and whoever has it open keeps one, by the sooner
 * day.
 */
export const give = defineTeamsChange({
  input: z.strictObject({
    by: givenBySchema,
    /** Left out, a law's course comes back as its law asks, and anything else is given once. */
    everyMonths: everyMonthsSchema.optional(),
    /** Which of the people a law names they are. Left out, the ones most people are. */
    lawGroup: z.string().optional(),
    /** Of the press, so one that's sent again gives it once. */
    requestId: uuidSchema().optional(),
    showOne: z.boolean().default(false),
    ticked: tickedSchema.optional(),
    to: givenToSchema,
    what: givenThingSchema,
    whoeverJoins: z.boolean(),
  }),
  name: "give",
  needs: "leads",
  output: z.object({ assignmentId: uuidSchema(), isGoing: z.boolean(), people: z.int() }),
  reach: "people",
  run: async (
    { actor, db, now, tx },
    {
      by,
      everyMonths: said,
      lawGroup: saidGroup,
      requestId,
      showOne,
      ticked,
      to,
      what,
      whoeverJoins,
    },
  ) => {
    const { organizationId, personId, userId } = actor;
    const checking = { db, organizationId, tx };
    await checkTargets({ actor, db }, to);
    await checkPlan(checking);

    const [{ row, title }, dueOn, named, rule] = await Promise.all([
      readThing(checking, what),
      checkDay(db, { day: by?.kind === "day" ? by.day : null, now }),
      to.kind === "some" ? findNamed(db, to) : [],
      readRule(db, { everyMonths: said, lawGroup: saidGroup, what }),
    ]);

    const [made] = await db
      .insert(tables.teamsAssignments)
      .values([
        {
          ...row,
          ...toDueColumns(by),
          dueOn,
          ...rule,
          forEveryone: to.kind === "everyone",
          givenById: personId,
          id: requestId,
          kind: what.kind,
          showOne,
          whoeverJoins,
        },
      ])
      .onConflictDoNothing()
      .returning();

    const assignment =
      made ??
      (requestId && (await db.query.teamsAssignments.findFirst({ where: { id: requestId } })));

    if (!assignment) {
      return notThere();
    }

    if (made && to.kind === "some") {
      const rows = [
        ...to.groupIds.map((groupId) => ({ assignmentId: assignment.id, groupId })),
        ...to.personIds.map((id) => ({ assignmentId: assignment.id, personId: id })),
      ];

      if (rows.length > 0) {
        await db.insert(tables.teamsAssignmentTargets).values(rows).onConflictDoNothing();
      }
    }

    if (made && ticked) {
      await sayWhoTheyAre(checking, { ticked, to, what });
    }

    const given = await giveOut(tx, { assignmentId: assignment.id, now, organizationId, userId });

    // After its people are held, as whatever gives to somebody waits for a course that's being written.
    if (made && what.kind === "training") {
      await askForLaws(tx, { now, organizationId, trainingIds: [what.trainingId], userId });
    }

    const after: HistoryFields = {
      by: toHistoryBy(by),
      everyMonths: rule.everyMonths,
      forEveryone: to.kind === "everyone",
      kind: what.kind,
      people: given.people,
      title,
      to: nameSome(named),
    };

    return {
      aboutId: assignment.id,
      after,
      before: null,
      isRepeat: !made,
      output: { assignmentId: assignment.id, ...given },
    };
  },
  tool: false,
});
