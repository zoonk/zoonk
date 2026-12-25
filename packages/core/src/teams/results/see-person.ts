import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { isInAMonth } from "../path/_utils/in-a-month";
import { byName } from "../people/_utils/by-name";
import { isAwayOn } from "../people/_utils/is-away";
import { readToday } from "../people/_utils/read-today";
import { getProofFile } from "../proof/_utils/proof-file";
import { toState, workStateSchema } from "./_utils/work-state";

const KINDS = ["language", "meeting", "news", "situation", "task", "training"] as const;

const workSchema = z.object({
  assignmentId: uuidSchema(),
  by: z.enum(["everyone", "firstMonth", "name", "team"]),
  /** False for what a first month gives a whole team: it's taken out of the month. */
  canTakeBack: z.boolean(),
  doneOn: z.date().nullable(),
  dueOn: z.date().nullable(),
  id: uuidSchema(),
  isRequired: z.boolean(),
  kind: z.enum(KINDS),
  language: z.string().nullable(),
  passed: z.enum(["notYet", "passed"]).nullable(),
  state: workStateSchema,
  title: z.string().nullable(),
});

type Given = {
  assignment: { forEveryone: boolean; pathId: string | null; targets: readonly unknown[] };
  round: number;
};

function isOnMonthAlone(work: Given & { kind: string }): boolean {
  return isInAMonth(work) && (work.kind === "meeting" || work.kind === "task");
}

function toBy(work: Given): z.output<typeof workSchema>["by"] {
  if (isInAMonth(work)) {
    return "firstMonth";
  }

  if (work.assignment.forEveryone) {
    return "everyone";
  }

  return work.assignment.targets.length > 0 ? "name" : "team";
}

/** What they were given and the day they finished each. How it went is theirs. */
export const seePerson = defineTeamsRead({
  input: z.strictObject({ personId: uuidSchema() }),
  name: "seePerson",
  needs: "leads",
  output: z.object({
    awayUntil: z.date().nullable(),
    certificates: z.array(
      z.object({
        code: z.string().nullable(),
        hasFile: z.boolean(),
        id: uuidSchema(),
        title: z.string(),
        validUntil: z.date().nullable(),
      }),
    ),
    groups: z.array(z.object({ id: uuidSchema(), name: z.string() })),
    hasMonth: z.boolean(),
    id: uuidSchema(),
    isAway: z.boolean(),
    name: z.string(),
    shown: z.array(z.object({ id: uuidSchema(), title: z.string().nullable() })),
    today: z.date(),
    works: z.array(workSchema),
  }),
  reach: "people",
  run: async ({ db, now }, { personId }) => {
    const listed = await db.teamsPerson.findMany({
      select: { id: true, userId: true },
      where: { id: personId, leftOn: null },
    });

    const earlier = await db.findEarlier(listed);

    const [person, works, shown, proofs, { today }] = await Promise.all([
      db.teamsPerson.findFirst({
        include: { groups: { include: { group: { select: { id: true, name: true } } } } },
        where: { id: personId, leftOn: null },
      }),
      db.teamsWork.findMany({
        include: {
          assignment: {
            select: {
              forEveryone: true,
              language: true,
              pathId: true,
              targets: { where: { personId } },
              words: true,
            },
          },
          situation: { select: { title: true } },
          training: { select: { cardId: true, title: true } },
        },
        orderBy: [{ doneOn: { nulls: "first", sort: "desc" } }, { dueOn: "asc" }, { id: "asc" }],
        where: { personId },
      }),
      db.teamsShownPractice.findMany({
        include: { situation: { select: { title: true } } },
        orderBy: [{ createdAt: "desc" }],
        where: { personId, until: { gt: now } },
      }),
      db.teamsProof.findMany({
        orderBy: [{ doneOn: "desc" }],
        where: {
          OR: [
            { personId, source: { in: ["elsewhere", "inPerson"] } },
            // What they took here in an earlier stay is no work of this one, and it still counts.
            { personId: { in: [...earlier.keys()] }, source: { not: "beforeZoonk" } },
          ],
          correctedBy: { none: {} },
        },
      }),
      readToday(db, now),
    ]);

    if (!person) {
      return notThere();
    }

    const good = proofs.filter(({ validUntil }) => !validUntil || validUntil >= today);

    return {
      awayUntil: person.awayUntil,
      certificates: good.map((proof) => ({
        code: proof.source === "elsewhere" ? null : proof.code,
        hasFile: getProofFile(proof) !== null,
        id: proof.id,
        title: proof.title,
        validUntil: proof.validUntil,
      })),
      groups: person.groups.map(({ group }) => group).toSorted(byName),
      hasMonth: works.some((work) => isInAMonth(work)),
      id: person.id,
      isAway: isAwayOn(today, person),
      name: person.name,
      shown: shown.map(({ id, situation }) => ({ id, title: situation?.title ?? null })),
      today,
      works: works
        .filter((work) => !isOnMonthAlone(work))
        .map(({ assignment, id, kind, result, situation, training, ...work }) => ({
          assignmentId: work.assignmentId,
          by: toBy({ assignment, round: work.round }),
          canTakeBack: assignment.pathId === null || assignment.targets.length > 0,
          doneOn: work.doneOn,
          dueOn: work.dueOn,
          id,
          isRequired: Boolean(training?.cardId),
          kind,
          language: assignment.language,
          passed: result,
          state: toState([work]),
          title: training?.title ?? situation?.title ?? assignment.words,
        })),
    };
  },
  tool: false,
});

/** A read can't say somebody's page was opened, since pages are fetched before anybody taps. */
export const openPerson = defineTeamsChange({
  input: z.strictObject({ personId: uuidSchema() }),
  name: "openPerson",
  needs: "leads",
  output: z.object({ personId: uuidSchema() }),
  reach: "people",
  run: async ({ db }, { personId }) => {
    const person = await db.teamsPerson.findFirst({ where: { id: personId, leftOn: null } });

    return person
      ? { aboutId: personId, after: null, before: null, output: { personId } }
      : notThere();
  },
  tool: false,
});
