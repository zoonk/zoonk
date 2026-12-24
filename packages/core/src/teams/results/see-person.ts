import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { byName } from "../people/_utils/by-name";
import { isAwayOn } from "../people/_utils/is-away";
import { readToday } from "../people/_utils/read-today";
import { getProofFile } from "../proof/_utils/proof-file";
import { toState, workStateSchema } from "./_utils/work-state";

const KINDS = ["language", "meeting", "news", "situation", "task", "training"] as const;

const workSchema = z.object({
  /** What gives it to them: something for more people is taken back from all of them. */
  assignmentId: uuidSchema(),
  by: z.enum(["everyone", "firstMonth", "name", "team"]),
  doneOn: z.date().nullable(),
  dueOn: z.date().nullable(),
  id: uuidSchema(),
  isRequired: z.boolean(),
  kind: z.enum(KINDS),
  language: z.string().nullable(),
  /** Of a test, and only that. */
  passed: z.enum(["notYet", "passed"]).nullable(),
  state: workStateSchema,
  title: z.string().nullable(),
});

/** What to do and who to meet in a first month is read there, on its days. */
function isOnMonthAlone({
  assignment: { pathId },
  kind,
}: {
  assignment: { pathId: string | null };
  kind: string;
}): boolean {
  return pathId !== null && (kind === "meeting" || kind === "task");
}

function toBy({
  forEveryone,
  pathId,
  targets,
}: {
  forEveryone: boolean;
  pathId: string | null;
  targets: readonly unknown[];
}): z.output<typeof workSchema>["by"] {
  if (pathId) {
    return "firstMonth";
  }

  if (forEveryone) {
    return "everyone";
  }

  return targets.length > 0 ? "name" : "team";
}

/** What somebody was given and the day they finished each. How it went is theirs. */
export const seePerson = defineTeamsRead({
  input: z.strictObject({ personId: uuidSchema() }),
  name: "seePerson",
  needs: "leads",
  output: z.object({
    awayUntil: z.date().nullable(),
    /** Training from elsewhere, or in person, that still counts. */
    certificates: z.array(
      z.object({
        /** Of a certificate of ours, which has a page. */
        code: z.string().nullable(),
        /** Whether there's a photo of it to open. */
        hasFile: z.boolean(),
        id: uuidSchema(),
        title: z.string(),
        validUntil: z.date().nullable(),
      }),
    ),
    groups: z.array(z.object({ id: uuidSchema(), name: z.string() })),
    /** Whether they have a first month, which has a page of its own. */
    hasMonth: z.boolean(),
    id: uuidSchema(),
    isAway: z.boolean(),
    name: z.string(),
    /** The practices they picked to show to whoever is asking. */
    shown: z.array(z.object({ id: uuidSchema(), title: z.string().nullable() })),
    today: z.date(),
    works: z.array(workSchema),
  }),
  reach: "people",
  run: async ({ db, now }, { personId }) => {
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
          OR: [{ validUntil: null }, { validUntil: { gte: now } }],
          correctedBy: { none: {} },
          personId,
          source: { in: ["elsewhere", "inPerson"] },
        },
      }),
      readToday(db, now),
    ]);

    if (!person) {
      return notThere();
    }

    return {
      awayUntil: person.awayUntil,
      certificates: proofs.map((proof) => ({
        code: proof.source === "inPerson" ? proof.code : null,
        hasFile: getProofFile(proof) !== null,
        id: proof.id,
        title: proof.title,
        validUntil: proof.validUntil,
      })),
      groups: person.groups.map(({ group }) => group).toSorted(byName),
      hasMonth: works.some(({ assignment }) => assignment.pathId !== null),
      id: person.id,
      isAway: isAwayOn(today, person),
      name: person.name,
      shown: shown.map(({ id, situation }) => ({ id, title: situation?.title ?? null })),
      today,
      works: works
        .filter((work) => !isOnMonthAlone(work))
        .map(({ assignment, id, kind, result, situation, training, ...work }) => ({
          assignmentId: work.assignmentId,
          by: toBy(assignment),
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

/** Somebody's page came on screen. A read can't say it, since pages are fetched before anybody taps. */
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
