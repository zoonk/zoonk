import "server-only";
import { decideExamIdentity } from "@zoonk/ai/tasks/research/exam-identity-decision";
import { type Exam, db, foundRow } from "@zoonk/db";
import { describeExam, findExam } from "./find-exam";
import { joinExams } from "./join-exams";

/**
 * Internal workflow bridge. Two names with no word in common can be one exam's, and its notice tells:
 * an exam with no other notice than this one becomes another name for one the notice was read for.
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
      .findFirst({
        where: { id: examId },
        with: { readings: { columns: {}, with: { source: { columns: { contentHash: true } } } } },
      })
      .then(foundRow),
    db.query.sources.findFirst({ columns: { contentHash: true }, where: { id: sourceId } }),
  ]);

  if (exam.mergedIntoId) {
    return findExam(examId);
  }

  const isOnlyOfNotice = exam.readings.every(
    ({ source }) => source?.contentHash === notice?.contentHash,
  );

  const others =
    notice && !exam.ownerId && isOnlyOfNotice
      ? await db.query.exams.findMany({
          columns: { country: true, id: true, name: true },
          where: {
            id: { ne: examId },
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

  // Another run that saw both at once may join them the other way first, which leaves one all the same.
  await joinExams({ fromId: exam.id, intoId: match.id });
  return findExam(exam.id);
}
