import "server-only";
import { decideExamIdentity } from "@zoonk/ai/tasks/research/exam-identity-decision";
import { type Exam, db, foundRow } from "@zoonk/db";
import { describeExam, findExam } from "./find-exam";
import { joinExams } from "./join-exams";

/**
 * Internal workflow bridge. Two names with no word in common can be one exam's, and its notice tells:
 * an exam nothing was read for yet becomes another name for the one its notice was already read for.
 * Null when it's an exam of its own.
 */
export async function joinExamOfNotice({
  examId,
  sourceId,
}: {
  examId: string;
  sourceId: string;
}): Promise<Exam | null> {
  const [exam, notice] = await Promise.all([
    db.query.exams
      .findFirst({ where: { id: examId }, with: { readings: { columns: { id: true }, limit: 1 } } })
      .then(foundRow),
    db.query.sources.findFirst({ columns: { contentHash: true }, where: { id: sourceId } }),
  ]);

  if (exam.mergedIntoId) {
    return findExam(examId);
  }

  const others =
    notice && !exam.ownerId && exam.readings.length === 0
      ? await db.query.exams.findMany({
          columns: { country: true, id: true, name: true },
          where: {
            readings: { source: { contentHash: notice.contentHash } },
            visibility: "public",
          },
        })
      : [];

  if (others.length === 0) {
    return null;
  }

  const match = await decideExamIdentity({
    candidates: others.map((other) => ({ ...describeExam(other), id: other.id })),
    request: describeExam(exam),
  });

  if (!match) {
    return null;
  }

  await joinExams({ fromId: exam.id, intoId: match.id });
  return findExam(match.id);
}
