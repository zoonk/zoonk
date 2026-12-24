import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange, defineOwnRead } from "../access/define-teams-capability";
import { type OwnDb } from "../access/own-db";
import { systemDb } from "../access/system-db";
import { type TeamsActor } from "../access/teams-actor";
import { notThere, refuse } from "../access/teams-answer";
import { getEdition } from "../trainings/get-edition";
import { countSeconds, leastSeconds } from "../work/_utils/list-needs";
import { listWorkNeeds, readOpenWorks } from "../work/_utils/open-works";
import { finishWork } from "../work/finish-work";
import { type WorkNeed, drawingSchema } from "../work/work-facts";
import { companyPartSchema, readCompanyPart } from "./company-part";

const MAX_NAME = 120;
const SECONDS_PER_MINUTE = 60;

const NEEDS = [
  "practice",
  "lessons",
  "check",
  "time",
  "inPerson",
  "signature",
  "signedSheet",
  "tick",
  "confirmation",
] as const satisfies readonly WorkNeed[];

const namedSchema = z.object({ id: uuidSchema(), name: z.string() });

/** One of their own works, which the person's door says is theirs before anything else of it is read. */
async function readMine({
  actor,
  db,
  now,
  tx = prisma,
  workId,
}: {
  actor: TeamsActor;
  db: OwnDb;
  now: Date;
  tx?: TransactionClient;
  workId: string;
}) {
  const mine = await db.teamsWork.findFirst({ where: { id: workId } });

  const [open] = mine
    ? await readOpenWorks(systemDb(tx, actor.organizationId), { now, workIds: [workId] })
    : [];

  return open ?? notThere();
}

const ownPartSchema = companyPartSchema.pick({ words: true });

/**
 * What's left of something they were given, after its lessons: the time a law fixes, the policy to sign, the part
 * somebody teaches. Their minutes are for them alone; the company sees that the time was reached.
 */
export const seeWhatsLeft = defineOwnRead({
  input: z.strictObject({ workId: uuidSchema() }),
  name: "seeWhatsLeft",
  output: z.object({
    /** Two people to ask, so nobody has to ask the one it's about. */
    answerers: z.array(namedSchema),
    cardId: z.string().nullable(),
    code: z.string().nullable(),
    isDone: z.boolean(),
    /** Their own, as they sign with it. */
    name: z.string(),
    /** What only the company can say about it, such as who to tell. */
    part: ownPartSchema,
    policy: z
      .object({
        hash: z.string(),
        language: z.string(),
        title: z.string().nullable(),
        words: z.string(),
      })
      .nullable(),
    /** In whole minutes. Null when no law fixes any, or no lesson here counted them. */
    time: z.object({ done: z.int(), least: z.int() }).nullable(),
    title: z.string(),
    trainingId: uuidSchema().nullable(),
    waitsFor: z.array(z.enum(NEEDS)),
  }),
  run: async ({ actor, db, now }, { workId }) => {
    const open = await readMine({ actor, db, now, workId });
    const { card, facts, isFirstTime, parts, work } = open;
    const { training } = work;
    const least = leastSeconds({ card, facts, isFirstTime });

    const answererIds = [training?.answererId, training?.otherAnswererId].filter(
      (id) => typeof id === "string",
    );

    const [answerers, proof, edition] = await Promise.all([
      db.names.findMany({ where: { id: { in: answererIds } } }),
      db.teamsProof.findFirst({ orderBy: [{ id: "desc" }], where: { workId } }),
      training &&
        getEdition({
          language: work.language ?? work.person.language,
          organizationId: actor.organizationId,
          trainingId: training.id,
        }),
    ]);

    return {
      answerers: answererIds.flatMap((id) => answerers.find((person) => person.id === id) ?? []),
      cardId: training?.cardId ?? null,
      code: proof?.code ?? null,
      isDone: work.doneOn !== null,
      name: actor.name,
      part: training ? readCompanyPart(training) : { words: {} },
      policy: training?.policy ?? null,
      time:
        least === null || parts.length === 0
          ? null
          : {
              done: Math.min(
                Math.floor(countSeconds(parts) / SECONDS_PER_MINUTE),
                least / SECONDS_PER_MINUTE,
              ),
              least: least / SECONDS_PER_MINUTE,
            },
      title: edition?.title ?? training?.title ?? "",
      trainingId: work.trainingId,
      waitsFor: work.doneOn ? [] : listWorkNeeds(open),
    };
  },
});

/**
 * They read the company's policy and sign it: the exact words that were on their screen, their name and the
 * instant, which is ours. Words that changed meanwhile are shown again.
 */
export const signPolicy = defineOwnChange({
  input: z
    .strictObject({
      drawing: drawingSchema.optional(),
      how: z.enum(["drawn", "tap", "typed"]),
      name: z.string().trim().min(1).max(MAX_NAME),
      textHash: z.string().min(1),
      workId: uuidSchema(),
    })
    .refine(({ drawing, how }) => (how === "drawn") === (drawing !== undefined)),
  name: "signPolicy",
  output: z.object({ isDone: z.boolean() }),
  run: async ({ actor, db, now, tx }, { drawing, how, name, textHash, workId }) => {
    const { work } = await readMine({ actor, db, now, tx, workId });
    const policy = work.training?.policy;

    if (!policy || work.doneOn) {
      return notThere();
    }

    if (policy.hash !== textHash) {
      return refuse("wordsChanged");
    }

    const answer = await finishWork(tx, {
      facts: {
        signature: {
          policy: {
            at: now.toISOString(),
            ...(drawing && { drawing }),
            how,
            language: SUPPORTED_LOCALES.find((locale) => locale === policy.language) ?? "en",
            name,
            textHash,
          },
        },
      },
      now,
      organizationId: actor.organizationId,
      workId,
    });

    return { isDone: answer.status === "done" };
  },
});
