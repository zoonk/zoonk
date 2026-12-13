import { pickInPlacement } from "../../_test-utils/shown-choice";
import { answerTestOut } from "../test-out/answer-test-out";
import { finishTestOut } from "../test-out/finish-test-out";
import { getTestOut } from "../test-out/get-test-out";
import { startTestOut } from "../test-out/start-test-out";
import { type TestOutAnswerInput, type TestOutScope } from "../test-out/test-out-contract";

type Question = Awaited<ReturnType<typeof openTestOut>>["questions"][number];
type Answer = TestOutAnswerInput["answer"];

const ANSWER_MS = 8000;

/** Starts the learner's test-out and reads its sitting; throws when it can't start with questions. */
export async function openTestOut({ goalId, scope }: { goalId: string; scope: TestOutScope }) {
  const started = await startTestOut({ goalId, scope });

  if (started.status !== "ready") {
    throw new Error(`Expected a test-out with questions, got ${started.status}`);
  }

  const read = await getTestOut({ goalId, testOutId: started.testOutId });

  if (read.status !== "ready") {
    throw new Error(`Expected the started test-out, got ${read.status}`);
  }

  return read.testOut;
}

/**
 * Answers the sitting's questions in order (right, unless `answer` says otherwise), stopping after
 * `answered` of them, then finishes it.
 */
export async function takeTestOut({
  answer = (question) => pickInPlacement({ itemId: question.itemId }),
  answered,
  durationMs = ANSWER_MS,
  goalId,
  scope,
}: {
  answer?: (question: Question, index: number) => Answer | Promise<Answer>;
  answered?: number;
  durationMs?: number;
  goalId: string;
  scope: TestOutScope;
}) {
  const testOut = await openTestOut({ goalId, scope });
  const asked = testOut.questions.slice(0, answered);

  for (const [index, question] of asked.entries()) {
    // oxlint-disable-next-line no-await-in-loop -- Each answer goes to the question the last one left next.
    const given = await answer(question, index);

    // oxlint-disable-next-line no-await-in-loop -- Each answer goes to the question the last one left next.
    const saved = await answerTestOut({
      goalId,
      input: { answer: given, durationMs, itemId: question.itemId },
      testOutId: testOut.id,
    });

    if (saved.status !== "ready") {
      throw new Error(`Expected the answer saved, got ${saved.status}`);
    }
  }

  return { finished: await finishTestOut({ goalId, testOutId: testOut.id }), testOut };
}
