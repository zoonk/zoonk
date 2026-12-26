import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "@zoonk/utils/locale";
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
import { keepText } from "../work/texts";
import { type WorkNeed, drawingSchema, signatureSchema } from "../work/work-facts";
import { companyPartSchema, readCompanyPart, readCompanyWords } from "./company-part";

const MAX_NAME = 120;
const SECONDS_PER_MINUTE = 60;

const NEEDS = [
  "practice",
  "lessons",
  "companyWords",
  "check",
  "time",
  "inPerson",
  "signature",
  "signedSheet",
  "tick",
  "confirmation",
] as const satisfies readonly WorkNeed[];

const namedSchema = z.object({ id: uuidSchema(), name: z.string() });

async function readMine({
  actor,
  db: client,
  now,
  tx = db,
  workId,
}: {
  actor: TeamsActor;
  db: OwnDb;
  now: Date;
  tx?: TransactionClient;
  workId: string;
}) {
  const mine = await client.query.teamsWorks.findFirst({ where: { id: workId } });

  const [open] = mine
    ? await readOpenWorks(systemDb(tx, actor.organizationId), { now, tx, workIds: [workId] })
    : [];

  return open ?? notThere();
}

const ownPartSchema = companyPartSchema.pick({ words: true });

/** Their minutes are for them alone; the company sees that the time was reached. */
export const seeWhatsLeft = defineOwnRead({
  input: z.strictObject({ workId: uuidSchema() }),
  name: "seeWhatsLeft",
  output: z.object({
    /** Two people to ask, so nobody has to ask the one it's about. */
    answerers: z.array(namedSchema),
    cardId: z.string().nullable(),
    code: z.string().nullable(),
    isDone: z.boolean(),
    name: z.string(),
    part: ownPartSchema,
    policy: z
      .object({
        hash: z.string(),
        language: z.string(),
        title: z.string().nullable(),
        words: z.string(),
      })
      .nullable(),
    time: z.object({ done: z.int(), least: z.int() }).nullable(),
    title: z.string(),
    trainingId: uuidSchema().nullable(),
    waitsFor: z.array(z.enum(NEEDS)),
  }),
  run: async ({ actor, db: client, now }, { workId }) => {
    const open = await readMine({ actor, db: client, now, workId });
    const { card, isFirstTime, parts, reader, work } = open;
    const { training } = work;
    const least = leastSeconds({ card, isFirstTime, reader });

    const answererIds = [training?.answererId, training?.otherAnswererId].filter(
      (id) => typeof id === "string",
    );

    const [answerers, proof, edition] = await Promise.all([
      client.names.findMany({ where: { id: { in: answererIds } } }),
      client.query.teamsProofs.findFirst({ orderBy: { id: "desc" }, where: { workId } }),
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

/** What the company wrote for its people about this course, theirs to open at any time. */
export const seeCompanyWords = defineOwnRead({
  input: z.strictObject({ workId: uuidSchema() }),
  name: "seeCompanyWords",
  output: z.object({
    /** Null once nothing's written. */
    hash: z.string().nullable(),
    isRead: z.boolean(),
    part: ownPartSchema,
    title: z.string(),
  }),
  run: async ({ actor, db: client, now }, { workId }) => {
    const { work } = await readMine({ actor, db: client, now, workId });
    const { training } = work;
    const written = training && readCompanyWords(training);

    if (!training) {
      return notThere();
    }

    const edition = await getEdition({
      language: work.language ?? work.person.language,
      organizationId: actor.organizationId,
      trainingId: training.id,
    });

    const read = signatureSchema.safeParse(work.signature).data?.words;

    return {
      hash: written?.hash ?? null,
      isRead: work.doneOn !== null || !written || read?.textHash === written.hash,
      part: { words: written?.words ?? {} },
      title: edition?.title ?? training.title,
    };
  },
});

/** Words that changed while they were reading are shown again, and ones that are gone aren't asked for. */
export const sayWordsRead = defineOwnChange({
  input: z.strictObject({ textHash: z.string().min(1), workId: uuidSchema() }),
  name: "sayWordsRead",
  output: z.object({ isDone: z.boolean() }),
  run: async ({ actor, db: client, now, tx }, { textHash, workId }) => {
    const { company, today, work } = await readMine({ actor, db: client, now, tx, workId });
    const written = work.training && readCompanyWords(work.training);

    if (!work.training || work.doneOn) {
      return notThere();
    }

    if (written?.hash !== textHash) {
      return refuse("wordsChanged");
    }

    const { organizationId } = actor;

    await keepText(systemDb(tx, organizationId), {
      kind: "policy",
      language: company.languages[0] ?? DEFAULT_LOCALE,
      title: work.training?.title ?? null,
      words: written.text,
    });

    const answer = await finishWork(tx, {
      facts: { signature: { words: { on: toIsoDay(today), textHash } } },
      now,
      organizationId,
      workId,
    });

    return { isDone: answer.status === "done" };
  },
});

/**
 * It keeps the exact words that were on their screen, their name and the instant, which is ours. Words that
 * changed meanwhile are shown again.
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
  run: async ({ actor, db: client, now, tx }, { drawing, how, name, textHash, workId }) => {
    const { today, work } = await readMine({ actor, db: client, now, tx, workId });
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
            on: toIsoDay(today),
            signedInWith: actor.signedInWith,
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
