import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { samplePractice } from "@zoonk/testing/fixtures/activity-contents/activity-checks";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { lessonRunFixture } from "../lesson-player/_test-utils/lesson-run-fixture";
import {
  setupPlayableLesson,
  stepOfKind,
} from "../lesson-player/_test-utils/playable-lesson-setup";
import { checkLessonStep } from "../lesson-player/check-lesson-step";
import { answerMistakePractice } from "./answer-mistake-practice";
import { getMistakePractice } from "./get-mistake-practice";
import { updateMistakePracticePlace } from "./update-mistake-practice-place";

describe(updateMistakePracticePlace, () => {
  it("reopens a notebook placement and then the saved correction until Continue", async () => {
    const content = { ...activityContentFixtures.categorize, practice: samplePractice };

    const { lesson, user, steps } = await setupPlayableLesson({
      steps: [{ content, kind: "activity" }],
    });

    const stepId = stepOfKind(steps, "activity").id;
    const { id: runId } = await lessonRunFixture({ lessonId: lesson.id, userId: user.id });

    const answer = {
      answer: { kind: "assignment", pairs: { i1: "physical", i2: "physical", i3: "chemical" } },
      kind: "activity",
    } as const;

    const timeZone = "UTC";
    await checkLessonStep({ input: { answer, durationMs: 5000, runId, timeZone }, stepId });

    const mistake = foundRow(
      await db.query.mistakes.findFirst({ where: { stepId, userId: user.id } }),
    );

    await db
      .update(tables.mistakes)
      .set({ missedAt: new Date(Date.now() - MS_PER_DAY) })
      .where(eq(tables.mistakes.id, mistake.id));

    const read = () =>
      getMistakePractice({ includeAllFormats: true, resumePractice: true, timeZone });

    const first = await read();

    if (first.status !== "ready") {
      throw new Error(first.status);
    }

    const { roundId } = first;
    const scope = { mistakeId: mistake.id, roundId, timeZone };

    const draft = {
      answer: null,
      revision: 2,
      shown: 1,
      work: { state: '{"placements":{"i1":"physical"},"history":["i1"]}' },
    };

    await updateMistakePracticePlace({ ...scope, draft });
    await updateMistakePracticePlace({ ...scope, draft: { ...draft, revision: 1, work: {} } });

    await expect(read()).resolves.toMatchObject({ practice: [{ draft }], progress: [], roundId });

    const corrected = {
      ...answer,
      answer: { ...answer.answer, pairs: { ...answer.answer.pairs, i1: "chemical" } },
    };

    const result = await answerMistakePractice({
      input: {
        answer: corrected,
        attemptId: randomUUID(),
        durationMs: 4000,
        run: { answerIds: [], roundId },
        stepId,
        timeZone,
      },
      mistakeId: mistake.id,
    });

    expect(result).toMatchObject({ feedback: { isCorrect: true }, status: "ready" });

    await updateMistakePracticePlace({ ...scope, draft: { ...draft, revision: 3 } });

    await expect(read()).resolves.toMatchObject({
      practice: [{ submitted: { answer: corrected.answer, feedback: { isCorrect: true } } }],
      progress: [{ verdict: "right" }],
      roundId,
    });

    const retry = await answerMistakePractice({
      input: {
        answer,
        attemptId: randomUUID(),
        durationMs: 1000,
        practiceRetry: true,
        run: { answerIds: [], roundId },
        stepId,
        timeZone,
      },
      mistakeId: mistake.id,
    });

    expect(retry).toMatchObject({
      feedback: { isCorrect: true, lessonResult: { isCorrect: false } },
    });

    await expect(read()).resolves.toMatchObject({
      practice: [
        {
          submitted: {
            answer: answer.answer,
            feedback: { isCorrect: true, lessonResult: { isCorrect: false } },
          },
        },
      ],
      progress: [{ verdict: "right" }],
    });

    await updateMistakePracticePlace({ ...scope, draft: null });

    await expect(read()).resolves.toMatchObject({
      practice: [],
      progress: [{ verdict: "right" }],
      roundId,
    });
  });
});
