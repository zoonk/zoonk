import "server-only";
import { prisma } from "@zoonk/db";
import { toLearnerBlueprint } from "../../../library/exams/words/learner-exam";
import { type ExamLookup, type StoredExam, readStoredExam } from "./exam-facts";

/** The stored exam again once it has words in the learner's language, so its dates read in it. */
export async function readWordedExam({
  blueprintId,
  lookup,
}: {
  blueprintId: string;
  lookup: ExamLookup;
}): Promise<StoredExam | null> {
  const official = await prisma.examBlueprint.findUnique({
    select: { edition: true, id: true, language: true },
    where: { id: blueprintId },
  });

  if (!official) {
    return null;
  }

  const blueprint = await toLearnerBlueprint({ blueprint: official, language: lookup.language });
  return readStoredExam({ blueprint, lookup });
}
