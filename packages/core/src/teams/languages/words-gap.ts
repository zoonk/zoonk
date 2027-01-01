import { type TeamsPerson, type TeamsText, type TeamsTraining } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type Reads } from "../access/open-door";
import {
  findIn,
  findPolicyHashIn,
  readCompanyWords,
  readCompanyWordsIn,
} from "../required/company-part";

/** One that isn't there in a day failed without a word, and can be asked for again. */
const WAIT_DAYS = 1;

type OwnWords = Pick<TeamsTraining, "companyFacts" | "policyHash"> & {
  policy: Pick<TeamsText, "language"> | null;
};

type WordsState = "missing" | "onItsWay" | "ready";

/** What the company wrote and `language` doesn't have yet. What it writes beside its policy is in its main language. */
export function listUnsaid(
  training: OwnWords,
  { language, main }: { language: string; main: string },
): { policy: boolean; words: boolean } {
  const { policy } = training;

  return {
    policy:
      policy !== null &&
      policy.language !== language &&
      findPolicyHashIn(training, language) === null,
    words:
      language !== main &&
      readCompanyWords(training) !== null &&
      readCompanyWordsIn(training, language) === null,
  };
}

function isBeingSaid(
  training: Pick<TeamsTraining, "companyFacts">,
  { language, now }: { language: string; now: Date },
): boolean {
  const askedAt = findIn(training, language)?.askedAt;
  return Boolean(askedAt) && Date.parse(askedAt ?? "") > now.getTime() - WAIT_DAYS * MS_PER_DAY;
}

/** Whether whoever reads `language` reads everything the company wrote about a course in it. */
export function getWordsState(
  training: OwnWords,
  reading: { language: string; main: string; now: Date },
): WordsState {
  const { policy, words } = listUnsaid(training, reading);

  if (!policy && !words) {
    return "ready";
  }

  return isBeingSaid(training, reading) ? "onItsWay" : "missing";
}

/** The company's words are in `language`, and each of these people reads another one. */
export const wordsGapSchema = z.object({
  hasPolicy: z.boolean(),
  language: z.string(),
  readers: z.array(
    z.object({
      ids: z.array(uuidSchema()),
      language: z.string(),
      names: z.array(z.string()),
      people: z.int(),
      state: z.enum(["missing", "onItsWay"]),
    }),
  ),
});

export type WordsGap = z.output<typeof wordsGapSchema>;

type Reader = Pick<TeamsPerson, "id" | "language" | "name">;

/** Null when everybody reads what the company wrote about the course in their own language, or it wrote nothing. */
export function findWordsGap(
  training: OwnWords,
  { main, now, people }: { main: string; now: Date; people: readonly Reader[] },
): WordsGap | null {
  const { policy } = training;

  const readers = [...Map.groupBy(people, ({ language }) => language ?? main)].flatMap(
    ([language, them]) => {
      const state = getWordsState(training, { language, main, now });

      return state === "ready"
        ? []
        : [
            {
              ids: them.map(({ id }) => id),
              language,
              names: them.map(({ name }) => name),
              people: them.length,
              state,
            },
          ];
    },
  );

  return readers.length > 0
    ? {
        hasPolicy: policy !== null,
        language: policy?.language ?? main,
        readers: readers.toSorted(
          (a, b) => b.people - a.people || a.language.localeCompare(b.language),
        ),
      }
    : null;
}

/** By course: whoever was given it and isn't done, against what the company wrote about it. */
export async function findWordsGaps(
  db: Reads<"teamsTrainings" | "teamsWorks">,
  { main, now, trainingIds }: { main: string; now: Date; trainingIds?: readonly string[] },
): Promise<ReadonlyMap<string, WordsGap>> {
  const trainings = await db.query.teamsTrainings.findMany({
    columns: { companyFacts: true, id: true, policyHash: true },
    where: {
      OR: [{ policyHash: { isNotNull: true } }, { companyFacts: { isNotNull: true } }],
      ...(trainingIds && { id: { in: [...trainingIds] } }),
      state: "ready",
    },
    with: { policy: { columns: { language: true } } },
  });

  const works =
    trainings.length === 0
      ? []
      : await db.query.teamsWorks.findMany({
          columns: { trainingId: true },
          orderBy: { personId: "asc" },
          where: {
            doneOn: { isNull: true },
            person: { leftOn: { isNull: true } },
            trainingId: { in: trainings.map(({ id }) => id) },
          },
          with: { person: { columns: { id: true, language: true, name: true } } },
        });

  return new Map(
    trainings.flatMap((training) => {
      const people = works.flatMap(({ person, trainingId }) =>
        trainingId === training.id ? [person] : [],
      );

      const gap = findWordsGap(training, { main, now, people });
      return gap ? [[training.id, gap] as const] : [];
    }),
  );
}

export async function readOwnWords(
  db: Reads<"teamsTrainings">,
  trainingId: string,
): Promise<OwnWords | null> {
  const training = await db.query.teamsTrainings.findFirst({
    columns: { companyFacts: true, policyHash: true },
    where: { id: trainingId },
    with: { policy: { columns: { language: true } } },
  });

  return training ?? null;
}
