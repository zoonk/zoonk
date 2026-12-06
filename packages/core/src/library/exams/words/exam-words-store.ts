import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import { getExamBlueprintCacheTag } from "../../../cache/tags";
import { type ExamText } from "./exam-text";
import { findExamWordProblems } from "./exam-word-problems";
import { type ExamWords, toExamWords } from "./exam-words";

/** Its message carries no exam text: a notice read from a learner's own files is private. */
class ExamWordProblemsError extends Error {
  constructor(problems: readonly string[]) {
    super(`${problems.length} of an exam's names would be taken for another in its new wording.`);
    this.name = "ExamWordProblemsError";
  }
}

export async function loadExamWords(
  { examBlueprintId, language }: { examBlueprintId: string; language: string },
  db: TransactionClient = prisma,
): Promise<ExamWords> {
  const row = await db.examBlueprintWords.findUnique({
    select: { words: true },
    where: { blueprintLanguage: { examBlueprintId, language: getBaseLanguage(language) } },
  });

  return toExamWords(row?.words);
}

/**
 * Adds wordings for texts that have none: one already kept wins, so two runs translating the same
 * text agree on the first. Throws without saving when a new wording would make two names one.
 */
export async function addExamWords({
  exam,
  examBlueprintId,
  language,
  words,
}: {
  exam: ExamText;
  examBlueprintId: string;
  language: string;
  words: ExamWords;
}): Promise<ExamWords> {
  const code = getBaseLanguage(language);

  const kept = await prisma.$transaction(async (tx) => {
    await tx.examBlueprintWords.createMany({
      data: [{ examBlueprintId, language: code }],
      skipDuplicates: true,
    });

    const [locked] = await tx.$queryRaw<{ words: unknown }[]>`
      SELECT words FROM exam_blueprint_words
      WHERE exam_blueprint_id = ${examBlueprintId}::uuid AND language = ${code}
      FOR UPDATE`;

    const before = toExamWords(locked?.words);
    const merged = { ...words, ...before };
    const known = new Set(findExamWordProblems({ exam, words: before }));

    const problems = findExamWordProblems({ exam, words: merged }).filter(
      (problem) => !known.has(problem),
    );

    if (problems.length > 0) {
      throw new ExamWordProblemsError(problems);
    }

    await tx.$executeRaw`
      UPDATE exam_blueprint_words
      SET words = ${JSON.stringify(words)}::jsonb || words, updated_at = CURRENT_TIMESTAMP
      WHERE exam_blueprint_id = ${examBlueprintId}::uuid AND language = ${code}`;

    return merged;
  });

  revalidateCacheTags([getExamBlueprintCacheTag(examBlueprintId)]);

  return kept;
}
