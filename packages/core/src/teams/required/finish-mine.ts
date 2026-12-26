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
import {
  type CompanyWords,
  companyPartSchema,
  findPolicyHashIn,
  readCompanyWords,
  readCompanyWordsIn,
} from "./company-part";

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

type Mine = Awaited<ReturnType<typeof readMine>>;

const ownPartSchema = companyPartSchema.pick({ words: true });

/** What the company wrote, and the language it's in. */
const partInSchema = ownPartSchema.extend({ language: z.string() });

const policySchema = z.object({
  hash: z.string(),
  language: z.string(),
  title: z.string().nullable(),
  words: z.string(),
});

function readMainLanguage({ company }: Mine): string {
  return company.languages[0] ?? DEFAULT_LOCALE;
}

/** Theirs when somebody had it written, which `own` is then said beside. Else the company's own words alone. */
async function readTheirPolicy(
  mine: Mine,
  { organizationId, tx = db }: { organizationId: string; tx?: TransactionClient },
) {
  const { person, training } = mine.work;
  const own = training?.policy ?? null;

  const hash = training && findPolicyHashIn(training, person.language ?? readMainLanguage(mine));

  const theirs =
    hash && (await systemDb(tx, organizationId).query.teamsTexts.findFirst({ where: { hash } }));

  return theirs ? { own, shown: theirs } : { own: null, shown: own };
}

function toPart(written: CompanyWords | null, language: string) {
  return written && { hash: written.hash, language, words: written.words };
}

function readTheirWords(mine: Mine) {
  const { person, training } = mine.work;
  const main = readMainLanguage(mine);
  const language = person.language ?? main;
  const own = training && readCompanyWords(training);
  const theirs = training && readCompanyWordsIn(training, language);

  return theirs
    ? { own: toPart(own, main), shown: toPart(theirs, language) }
    : { own: null, shown: toPart(own, main) };
}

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
    /** The company's own words, when `policy` says them in another language. */
    ownPolicy: policySchema.nullable(),
    part: partInSchema,
    policy: policySchema.nullable(),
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

    const [answerers, proof, policy, edition] = await Promise.all([
      client.names.findMany({ where: { id: { in: answererIds } } }),
      client.query.teamsProofs.findFirst({ orderBy: { id: "desc" }, where: { workId } }),
      readTheirPolicy(open, actor),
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
      ownPolicy: policy.own,
      part: readTheirWords(open).shown ?? { language: readMainLanguage(open), words: {} },
      policy: policy.shown,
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
    /** The company's own words, when `part` says them in another language. */
    own: partInSchema.extend({ hash: z.string() }).nullable(),
    part: partInSchema,
    title: z.string(),
  }),
  run: async ({ actor, db: client, now }, { workId }) => {
    const mine = await readMine({ actor, db: client, now, workId });
    const { work } = mine;
    const { training } = work;
    const written = training && readCompanyWords(training);
    const { own, shown } = readTheirWords(mine);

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
      hash: shown?.hash ?? null,
      isRead: work.doneOn !== null || !written || (read?.of ?? read?.textHash) === written.hash,
      own,
      part: shown ?? { language: readMainLanguage(mine), words: {} },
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
    const mine = await readMine({ actor, db: client, now, tx, workId });
    const { today, work } = mine;
    const own = work.training && readCompanyWords(work.training);
    const main = readMainLanguage(mine);
    const language = work.person.language ?? main;
    const theirs = work.training && readCompanyWordsIn(work.training, language);

    if (!work.training || work.doneOn) {
      return notThere();
    }

    if (!own || (own.hash !== textHash && theirs?.hash !== textHash)) {
      return refuse("wordsChanged");
    }

    const { organizationId } = actor;
    const { title } = work.training;
    const texts = systemDb(tx, organizationId);
    await keepText(texts, { kind: "policy", language: main, title, words: own.text });

    if (theirs) {
      await keepText(texts, { kind: "policy", language, title, words: theirs.text });
    }

    const of = own.hash === textHash ? undefined : own.hash;

    const answer = await finishWork(tx, {
      facts: { signature: { words: { ...(of && { of }), on: toIsoDay(today), textHash } } },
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
    const mine = await readMine({ actor, db: client, now, tx, workId });
    const { today, work } = mine;
    const { own, shown } = await readTheirPolicy(mine, { ...actor, tx });

    if (!shown || work.doneOn) {
      return notThere();
    }

    const policy = [shown, own].find((said) => said?.hash === textHash);

    if (!policy) {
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
            ...(own && own.hash !== textHash && { of: own.hash }),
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
