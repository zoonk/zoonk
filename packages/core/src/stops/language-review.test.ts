import { db, eq, foundRow, tables } from "@zoonk/db";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { dueSkillFixture } from "../sessions/_test-utils/session-goal";
import { lessonQuestionItem } from "../sessions/_utils/lesson-question";
import { showChoiceInBlock } from "../sessions/_utils/session-items";
import { answerStudyQuestion } from "../sessions/answer-study-question";
import { type LessonQuestion, readBlockPayload } from "../sessions/block-payload";
import { finishStudyBlock } from "../sessions/finish-study-block";
import { getStudyBlock } from "../sessions/get-study-block";
import { languageBlockFixture, nounLesson } from "./_test-utils/language-block";
import { PATH_NOW, PATH_TODAY, pick } from "./_test-utils/path-goal";
import { readNext, startedStop } from "./_test-utils/play-stop";

const LESSONS = [
  nounLesson(["rent", "aluguel"]),
  nounLesson(["desk", "armário"]),
  nounLesson(["lamp", "abajur"]),
];

/** A learner who finished these lessons, one of them today, on topics nobody wrote a question about. */
async function studiedLanguage(contents: typeof LESSONS) {
  const fixture = await languageBlockFixture({ contents, ends: contents.map(() => "done") });
  const { goal, lessons, skills } = fixture;
  const session = await studySessionFixture({ goalId: goal.id, userId: goal.userId });

  await db.delete(tables.items).where(eq(tables.items.skillId, pick(skills, 0).id));

  await Promise.all([
    dueSkillFixture({ skillId: pick(skills, 0).id, userId: goal.userId }),
    studySessionBlockFixture({
      completedAt: PATH_NOW,
      finishedOn: PATH_TODAY,
      kind: "learn",
      lessonId: pick(lessons, 0).id,
      sessionId: session.id,
      status: "completed",
    }),
  ]);

  return fixture;
}

async function openReview(goalId: string) {
  const { nextKey, review } = await readNext(goalId);
  const { opening } = await startedStop({ goalId, stopKey: nextKey ?? "" });

  if (opening.kind !== "session" || !opening.blockId) {
    throw new Error("Expected the Review to open");
  }

  const ids = { blockId: opening.blockId, sessionId: opening.sessionId };

  const block = foundRow(
    await db.query.studySessionBlocks.findFirst({ where: { id: ids.blockId } }),
  );

  return { asked: readBlockPayload(block).lessonQuestions ?? [], ids, review };
}

function pickOption({
  blockId,
  question,
  right,
}: {
  blockId: string;
  question: LessonQuestion;
  right: boolean;
}) {
  const shown = showChoiceInBlock({ blockId, item: lessonQuestionItem(question) });

  return {
    selectedIndex:
      shown.format === "multipleChoice"
        ? shown.content.options.findIndex((option) => option.isCorrect === right)
        : -1,
  };
}

describe("a language Review", () => {
  it("asks ten questions made of the learner's own lessons, keeps a miss and varies the next day", async () => {
    freezeClock(PATH_NOW);
    const { goal, lessons } = await studiedLanguage(LESSONS);
    const { asked, ids, review } = await openReview(goal.id);

    expect(review).toMatchObject({ kind: "review", questions: 10, status: "todo" });
    expect(asked).toHaveLength(10);
    expect(new Set(asked.map(({ question }) => question)).size).toBe(10);

    const steps = await db.query.steps.findMany({
      where: { id: { in: asked.map(({ stepId }) => stepId) } },
    });

    expect(new Set(steps.map(({ lessonId }) => lessonId))).toStrictEqual(
      new Set(lessons.slice(0, 3).map(({ id }) => id)),
    );

    for (const [index, question] of asked.entries()) {
      const right = index > 0;

      // oxlint-disable-next-line no-await-in-loop -- One answer at a time, as a learner gives them.
      await expect(
        answerStudyQuestion({
          ...ids,
          input: {
            answer: pickOption({ blockId: ids.blockId, question, right }),
            durationMs: 4000,
            itemId: question.id,
          },
        }),
      ).resolves.toMatchObject({ feedback: { isCorrect: right, savedToNotebook: !right } });
    }

    const reopened = await getStudyBlock(ids);

    expect(
      reopened.status === "ready" &&
        reopened.detail.questions.map(({ answered }) => answered?.isCorrect),
    ).toStrictEqual(asked.map((_, index) => index > 0));

    await expect(finishStudyBlock({ ...ids, input: {} })).resolves.toMatchObject({
      completion: { correct: 9, total: 10 },
    });

    // Missed today, so its topic is due tomorrow.
    vi.setSystemTime(new Date(PATH_NOW.getTime() + MS_PER_DAY));

    await expect(readNext(goal.id)).resolves.toMatchObject({ review: { questions: 10 } });
  });

  it("waits while the lessons can't fill it", async () => {
    freezeClock(PATH_NOW);
    const { goal, skills } = await studiedLanguage(LESSONS.slice(0, 1));

    await expect(readNext(goal.id)).resolves.toMatchObject({ review: null });

    await db
      .delete(tables.learnerSkills)
      .where(eq(tables.learnerSkills.skillId, pick(skills, 0).id));

    await expect(readNext(goal.id)).resolves.toMatchObject({ review: null });
  });
});
