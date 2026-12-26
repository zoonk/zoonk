import "server-only";
import { translateCompanyWords } from "@zoonk/ai/tasks/teams/translate-company-words";
import { type TransactionClient, db, eq, foundRow, tables } from "@zoonk/db";
import { DEFAULT_LOCALE, type SupportedLocale } from "@zoonk/utils/locale";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "../../library/generation/content-analytics";
import { systemDb } from "../access/system-db";
import { readHouseWords } from "../company/house-words";
import { readCompanyWords } from "../required/company-part";
import { lockTraining } from "../trainings/lock-training";
import { keepText } from "../work/texts";
import { addInAnother } from "./add-words-language";
import { listUnsaid } from "./words-gap";

/** What one call reads and writes well: a long policy goes in several. */
const MAX_CALL_CHARACTERS = 8000;

type Asked = { language: SupportedLocale; organizationId: string; trainingId: string };

const NEED = "need:";
const TITLE = "title";
const POLICY = "policy";

type Line = { part: string; text: string };

/** What was asked for, by the words it says again. A line somebody left empty stays empty and isn't sent. */
export type WordsToWrite = { calls: Line[][]; policyHash: string | null; wordsHash: string | null };

function toCalls(lines: readonly Line[]): Line[][] {
  const calls: Line[][] = [];
  let size = 0;

  for (const line of lines) {
    const last = calls.at(-1);
    size += line.text.length;

    if (last && size <= MAX_CALL_CHARACTERS) {
      last.push(line);
    } else {
      calls.push([line]);
      size = line.text.length;
    }
  }

  return calls;
}

function toLines(part: string, words: string): Line[] {
  return words.split("\n").map((text) => ({ part, text }));
}

async function readTraining(tx: TransactionClient, { organizationId, trainingId }: Asked) {
  const client = systemDb(tx, organizationId);

  const [training, { languages }] = await Promise.all([
    client.query.teamsTrainings.findFirst({ where: { id: trainingId }, with: { policy: true } }),
    client.query.teamsCompanies.findFirst().then(foundRow),
  ]);

  return training && training.state !== "retired"
    ? { main: languages[0] ?? DEFAULT_LOCALE, training }
    : null;
}

/** Internal workflow bridge. Null when somebody took it off the list, or it says it already. */
export async function readWordsToWrite(asked: Asked): Promise<WordsToWrite | null> {
  const found = await readTraining(db, asked);

  if (!found) {
    return null;
  }

  const { main, training } = found;
  const { policy } = training;
  const unsaid = listUnsaid(training, { language: asked.language, main });
  const words = unsaid.words ? readCompanyWords(training) : null;

  const lines = [
    ...(policy && unsaid.policy
      ? [...toLines(TITLE, policy.title ?? ""), ...toLines(POLICY, policy.words)]
      : []),
    ...Object.entries(words?.words ?? {}).flatMap(([need, said]) =>
      toLines(`${NEED}${need}`, said),
    ),
  ];

  return lines.length > 0
    ? {
        calls: toCalls(lines),
        policyHash: unsaid.policy ? training.policyHash : null,
        wordsHash: words?.hash ?? null,
      }
    : null;
}

/** Internal workflow bridge, one model call: these lines in the other language. */
export async function writeWordLines({
  analytics,
  language,
  lines,
  organizationId,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  language: SupportedLocale;
  lines: readonly Line[];
  organizationId: string;
  workflowRunId: string;
}): Promise<Line[]> {
  const spoken = lines.filter(({ text }) => text.trim() !== "");

  if (spoken.length === 0) {
    return [...lines];
  }

  const { data } = await translateCompanyWords({
    analytics: toContentAnalytics({
      analytics,
      scope: { ownerId: null, teamId: organizationId },
      workflowRunId,
    }),
    houseWords: await readHouseWords(organizationId),
    language,
    lines: spoken.map(({ text }) => text.trim()),
  });

  const written = new Map(spoken.map((line, index) => [line, data.lines[index] ?? ""]));
  return lines.map((line) => ({ ...line, text: written.get(line) ?? "" }));
}

function joinPart(lines: readonly Line[], part: string): string {
  return lines
    .filter((line) => line.part === part)
    .map(({ text }) => text)
    .join("\n")
    .trim();
}

/**
 * Internal workflow bridge. Words the company changed meanwhile are left out: these say the ones before. Whether any
 * were kept, since a company pays only for words it got.
 */
export async function saveWrittenWords({
  asked: { policyHash, wordsHash },
  lines,
  ...given
}: Asked & { asked: Omit<WordsToWrite, "calls">; lines: readonly Line[] }): Promise<boolean> {
  const { language, organizationId } = given;

  return db.transaction(async (tx) => {
    const training = await lockTraining(tx, given);
    const client = systemDb(tx, organizationId);

    if (!training) {
      return false;
    }

    const isPolicyKept = policyHash !== null && policyHash === training.policyHash;
    const areWordsKept = wordsHash !== null && wordsHash === readCompanyWords(training)?.hash;

    if (!isPolicyKept && !areWordsKept) {
      return false;
    }

    const needs = Object.fromEntries(
      [...new Set(lines.map(({ part }) => part))]
        .filter((part) => part.startsWith(NEED))
        .map((part) => [part.slice(NEED.length), joinPart(lines, part)]),
    );

    const companyFacts = addInAnother(training, {
      language,
      said: {
        askedAt: null,
        ...(isPolicyKept && {
          policy: {
            hash: await keepText(client, {
              kind: "policy",
              language,
              title: joinPart(lines, TITLE) || null,
              words: joinPart(lines, POLICY),
            }),
            of: policyHash,
          },
        }),
        ...(areWordsKept && { words: { of: wordsHash, words: needs } }),
      },
    });

    await client
      .update(tables.teamsTrainings)
      .set({ companyFacts })
      .where(eq(tables.teamsTrainings.id, training.id));

    return true;
  });
}

/** Internal workflow bridge, however its run ended: what still isn't there can be asked for again. */
export async function endWordsWriting(given: Asked): Promise<void> {
  await db.transaction(async (tx) => {
    const training = await lockTraining(tx, given);

    if (training) {
      const { language, organizationId } = given;

      await systemDb(tx, organizationId)
        .update(tables.teamsTrainings)
        .set({ companyFacts: addInAnother(training, { language, said: { askedAt: null } }) })
        .where(eq(tables.teamsTrainings.id, training.id));
    }
  });
}
