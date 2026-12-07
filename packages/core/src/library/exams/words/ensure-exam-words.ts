import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import {
  type TranslateExamWordsParams,
  translateExamWords,
} from "@zoonk/ai/tasks/research/translate-exam-words";
import { type TransactionClient, prisma } from "@zoonk/db";
import { SUPPORTED_LOCALES, getContentLocale } from "@zoonk/utils/locale";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import {
  getExamBlueprintCacheTag,
  getGoalsCacheTag,
  getLearnerModelCacheTag,
} from "../../../cache/tags";
import { formatExamName } from "../../../exams/exam-name";
import { readTestedLanguage } from "../blueprint-language";
import { dateSourceWords } from "./exam-publication";
import { type ExamText, type ExamWordKind } from "./exam-text";
import { listExamWords, missingExamWords, needsExamWords, toExamWords } from "./exam-words";
import { saveExamWords } from "./exam-words-store";
import { toExamText } from "./learner-exam";

/** Names other texts are built from, so they're worded first and the rest agree with them. */
const NAME_KINDS: ReadonlySet<ExamWordKind> = new Set([
  "examName",
  "role",
  "subject",
  "shortName",
  "group",
  "choiceGroup",
  "section",
  "session",
  "part",
  "scale",
]);

type ExamLanguage = { examBlueprintId: string; incoming?: ExamText; language: string };

async function loadMissing(
  { examBlueprintId, incoming, language }: ExamLanguage,
  db: TransactionClient,
) {
  const blueprint = await db.examBlueprint.findUnique({ where: { id: examBlueprintId } });

  if (!blueprint || !needsExamWords({ blueprintLanguage: blueprint.language, language })) {
    return null;
  }

  const official = incoming ?? toExamText(blueprint);

  const [sources, notices, cutoffs, weights, row] = await Promise.all([
    dateSourceWords(db, official),
    db.sourceChangeNotice.findMany({ select: { message: true }, where: { examBlueprintId } }),
    db.targetCutoff.findMany({
      select: { edition: true, quota: true, sourceTitle: true },
      where: { examBlueprintId, status: "found" },
    }),
    db.examCourseWeights.findMany({
      select: { edition: true, sourceTitle: true },
      where: { examBlueprintId, status: "found" },
    }),
    db.examBlueprintWords.findUnique({
      select: { wordedAt: true, words: true },
      where: { blueprintLanguage: { examBlueprintId, language } },
    }),
  ]);

  const exam: ExamText = {
    ...official,
    captions: [
      ...(official.captions ?? []),
      ...(incoming ? listExamWords(toExamText(blueprint)) : []),
      ...sources,
      ...notices.map(({ message }) => ({ kind: "changeNotice" as const, text: message })),
      ...weights.flatMap(({ edition, sourceTitle }) =>
        [edition, sourceTitle].flatMap((text) =>
          text ? [{ kind: "cutoffCaption" as const, text }] : [],
        ),
      ),
      ...cutoffs.flatMap(({ edition, quota, sourceTitle }) =>
        [edition, quota, sourceTitle].flatMap((caption) =>
          caption ? [{ kind: "cutoffCaption" as const, text: caption }] : [],
        ),
      ),
    ],
  };

  const list = listExamWords(exam);

  const words = toExamWords(row?.words);

  return {
    blueprint,
    exam,
    list,
    missing: missingExamWords({ list, words }),
    registered: Boolean(row),
    wordedAt: row?.wordedAt,
    words,
  };
}

/** The languages the exam already has words in, which a new reading of it must keep whole. */
export async function listExamWordLanguages(examBlueprintId: string): Promise<string[]> {
  const rows = await prisma.examBlueprintWords.findMany({
    select: { language: true },
    where: { examBlueprintId },
  });

  return rows.map((row) => row.language);
}

type WordingRequest = ExamLanguage & {
  analytics?: TranslateExamWordsParams["analytics"];
  serviceTier?: ServiceTier;
};

const MODEL_TRANSACTION_MS = 180_000;

/** A POST and a workflow step take the same database claim before either calls the model. */
export async function ensureStoredExamWords({
  analytics,
  serviceTier,
  ...request
}: WordingRequest): Promise<boolean> {
  const language = getContentLocale(request.language);

  if (!language) {
    throw new Error("Unsupported exam wording language");
  }

  const key = { ...request, language };
  const { examBlueprintId } = key;
  const initial = await loadMissing(key, prisma);

  if (!initial) {
    return false;
  }

  if (initial.missing.length === 0 && initial.wordedAt) {
    return false;
  }

  if (!initial.registered) {
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM exam_blueprints WHERE id=${examBlueprintId}::uuid FOR SHARE`;

      await tx.examBlueprintWords.createMany({
        data: { examBlueprintId, language },
        skipDuplicates: true,
      });
    });
  }

  await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`exam-words:${examBlueprintId}:${language}`}, 0))`;
      const latest = await loadMissing(key, tx);

      if (!latest || (latest.missing.length === 0 && latest.wordedAt)) {
        return;
      }

      const { blueprint, exam, list, missing, words } = latest;

      const known = list.flatMap(({ kind, text }) => {
        const translation = words[text];
        return NAME_KINDS.has(kind) && translation ? [{ text, translation }] : [];
      });

      const generated =
        missing.length > 0
          ? await translateExamWords({
              analytics: blueprint.ownerId ? { ...analytics, contentScope: "personal" } : analytics,
              exam: formatExamName(blueprint),
              known,
              language,
              lines: missing,
              serviceTier,
              testedLanguage: readTestedLanguage(exam.structure),
            })
          : null;

      await saveExamWords(tx, {
        exam,
        examBlueprintId,
        language,
        words: generated?.data.words ?? {},
      });

      await tx.examBlueprintWords.update({
        data: { wordedAt: new Date() },
        where: { blueprintLanguage: { examBlueprintId, language } },
      });
    },
    { maxWait: MODEL_TRANSACTION_MS, timeout: MODEL_TRANSACTION_MS },
  );

  const goals = await prisma.goal.findMany({
    select: { language: true, userId: true },
    where: { examBlueprintId },
  });

  revalidateCacheTags([
    getExamBlueprintCacheTag(examBlueprintId),
    ...goals
      .filter((goal) => getContentLocale(goal.language) === language)
      .flatMap(({ userId }) => [getGoalsCacheTag(userId), getLearnerModelCacheTag(userId)]),
  ]);

  return true;
}

export async function ensureGoalExamWords(goal: {
  examBlueprintId: string | null;
  language: string;
}) {
  if (!goal.examBlueprintId) {
    return false;
  }

  return ensureStoredExamWords({ examBlueprintId: goal.examBlueprintId, language: goal.language });
}

export async function ensureGoalExamWordsById(goalId: string, userId?: string) {
  const goal = await prisma.goal.findFirst({
    select: { examBlueprintId: true, language: true },
    where: { id: goalId, userId },
  });

  if (goal) {
    await ensureGoalExamWords(goal);
  }
}

/** Includes goals linked by a previous release after the migration registered existing goals. */
export async function listOwedExamWords(after: string | null) {
  return prisma.$queryRaw<{ examBlueprintId: string; language: string }[]>`
    WITH pending AS (
      SELECT DISTINCT b.id, lower(split_part(g.language,'-',1)) AS language
      FROM goals g JOIN exam_blueprints b ON b.id=g.exam_blueprint_id
      LEFT JOIN exam_blueprint_words w ON w.exam_blueprint_id=b.id AND w.language=lower(split_part(g.language,'-',1))
      WHERE w.worded_at IS NULL AND lower(split_part(g.language,'-',1)) <> lower(split_part(b.language,'-',1))
        AND lower(split_part(g.language,'-',1)) = ANY(${[...SUPPORTED_LOCALES]}::text[])
        AND (${after}::uuid IS NULL OR b.id > ${after}::uuid)
    )
    SELECT id AS "examBlueprintId", language FROM pending
    WHERE id IN (SELECT DISTINCT id FROM pending ORDER BY id LIMIT 50)
    ORDER BY id, language
  `;
}
