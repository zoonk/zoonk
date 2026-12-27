import { randomUUID } from "node:crypto";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { seeTestToTake } from "../tests/own-test";
import { answerTest, startTest } from "../tests/take-test";
import { ready } from "./test-school";

/** Whoever is signed in opens a test and answers its first question, right or wrong as it's shuffled. */
export async function answerFirst(assignmentId: string): Promise<{ workId: string }> {
  const { workId } = await ready(changeSchool(startTest, { assignmentId }));
  const { open } = await ready(askSchool(seeTestToTake, { assignmentId }));

  await ready(
    changeSchool(answerTest, {
      answer: { selectedIndex: 0 },
      at: new Date().toISOString(),
      durationMs: 5000,
      questionId: open?.questions[0]?.questionId ?? "",
      submissionId: randomUUID(),
      workId,
    }),
  );

  return { workId };
}
