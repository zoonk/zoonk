import { randomUUID } from "node:crypto";
import { found, prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { playableMistakeFixture } from "@zoonk/testing/fixtures/learner";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { describe, expect, it } from "vitest";
import { mockSession, mockSiteSession } from "../../_test-utils/mock-session";
import { claimLessonQuestionAnswer } from "../../lesson-questions/answer-lifecycle";
import { createLessonQuestion } from "../../lesson-questions/create-lesson-question";
import { getLessonQuestion } from "../../lesson-questions/get-lesson-question";
import { getLessonQuestionThread } from "../../lesson-questions/get-lesson-question-thread";
import { answerMistakePractice } from "../../mistakes/answer-mistake-practice";
import { getMistakePractice } from "../../mistakes/get-mistake-practice";
import { listCurrentUserMistakes } from "../../mistakes/list-current-user-mistakes";
import { openMistakeLesson } from "../../mistakes/open-mistake-lesson";
import { getLanguageUnitView } from "../../view-models/language/get-language-unit-view";

const YESTERDAY = new Date(Date.now() - 86_400_000);

/** A learner of a company who also studies one of its lessons in a goal of their own on Zoonk. */
async function learnerOfBoth() {
  const { answer, organization, owner } = await brandSiteFixture();
  const { id: organizationId } = organization;
  const { id: userId } = owner;
  const [first] = answer.lessons;

  if (!first) {
    throw new Error("The company's course needs a lesson");
  }

  const [goal, personal] = await Promise.all([
    goalFixture({ organizationId, primaryCourseId: answer.course.id, userId }),
    goalFixture({ primaryCourseId: answer.course.id, userId }),
  ]);

  await Promise.all([
    ...[goal, personal].map(({ id: goalId }) =>
      planFixture({
        goalId,
        graph: {
          skills: [
            { lessons: 1, name: "Invoices", outlined: true, round: 0, skillId: first.skillId },
          ],
        },
        items: [
          {
            chapterId: answer.chapter.id,
            kind: "lesson",
            lessonId: first.lesson.id,
            skillId: first.skillId,
          },
        ],
      }),
    ),
    learningProfileFixture({ activeGoalId: personal.id, userId }),
    prisma.orm.public.BrandPerson.create({ currentGoalId: goal.id, organizationId, userId }),
  ]);

  return { chapterId: answer.chapter.id, first, goal, organizationId, personal, userId };
}

function ask(lessonId: string, question: string, requestId: string = randomUUID()) {
  return createLessonQuestion({
    input: { context: { kind: "lesson" }, question, requestId },
    target: { kind: "lesson", lessonId },
  });
}

function readThread(lessonId: string) {
  return getLessonQuestionThread({ contextKind: "lesson", target: { kind: "lesson", lessonId } });
}

function listMistakes(goalId?: string) {
  return listCurrentUserMistakes({ goalId, limit: 20, offset: 0 });
}

describe("Studying on a company's site", () => {
  it("answers about a lesson without the questions asked about it elsewhere", async () => {
    const { first, goal, organizationId, userId } = await learnerOfBoth();
    const lessonId = first.lesson.id;
    const requestId = randomUUID();

    mockSession(userId);

    const elsewhere = await ask(lessonId, "Does this apply to my other job?", requestId);

    if (elsewhere.status !== "created") {
      throw new Error(`Expected a question, received ${elsewhere.status}`);
    }

    const { id: questionId } = elsewhere.question;

    await found(
      prisma.orm.public.LessonQuestion.where({ id: questionId }).updateAll({
        answer: "Yes, at your other job too.",
        status: "completed",
      }),
    );

    mockSiteSession({ organizationId, userId });

    await expect(readThread(lessonId)).resolves.toMatchObject({ thread: { questions: [] } });
    await expect(getLessonQuestion({ questionId })).resolves.toStrictEqual({ status: "notFound" });

    await expect(claimLessonQuestionAnswer({ questionId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(
      ask(lessonId, "Does this apply to my other job?", requestId),
    ).resolves.toStrictEqual({ status: "conflict" });

    const asked = await ask(lessonId, "When do I send the invoice?");

    if (asked.status !== "created") {
      throw new Error(`Expected a question, received ${asked.status}`);
    }

    const saved = await prisma.orm.public.LessonQuestion.where({
      id: asked.question.id,
    }).firstOrThrow();

    expect(saved.goalId).toBe(goal.id);

    await expect(
      claimLessonQuestionAnswer({ questionId: asked.question.id }),
    ).resolves.toMatchObject({ claim: { learnerMemory: [], priorTurns: [] }, status: "ready" });

    await expect(readThread(lessonId)).resolves.toMatchObject({
      thread: { questions: [{ id: asked.question.id }] },
    });
  });

  it("practices only what was missed in the company's own questions", async () => {
    const { first, goal, organizationId, personal, userId } = await learnerOfBoth();
    const shared = { createdAt: YESTERDAY, skillId: first.skillId, userId };

    const [own, zoonks] = await Promise.all([
      playableMistakeFixture(shared),
      playableMistakeFixture(shared),
    ]);

    await found(
      prisma.orm.public.Item.where({ id: own.itemId ?? "" }).updateAll({ organizationId }),
    );

    mockSiteSession({ organizationId, userId });

    await expect(listMistakes(goal.id)).resolves.toMatchObject({
      counts: { open: 1 },
      mistakes: [{ id: own.id }],
    });

    await expect(
      getMistakePractice({ goalId: goal.id, includeAllFormats: true }),
    ).resolves.toMatchObject({ practice: [{ mistakeId: own.id }] });

    const refused = await Promise.all([
      listMistakes(),
      listMistakes(personal.id),
      getMistakePractice({ includeAllFormats: true }),
      getMistakePractice({ goalId: personal.id, includeAllFormats: true }),
      openMistakeLesson(zoonks.id),
      answerMistakePractice({
        input: {
          answer: { selectedIndex: 0 },
          durationMs: 1000,
          itemId: zoonks.itemId ?? "",
          run: { answerIds: [], goalId: goal.id },
          showing: zoonks.id,
        },
        mistakeId: zoonks.id,
      }),
    ]);

    expect(refused.map((result) => result.status)).toStrictEqual(refused.map(() => "notFound"));
  });

  it("shows a language unit's own mistakes to someone with no goal in the language", async () => {
    const { chapterId, first, organizationId, userId } = await learnerOfBoth();
    const shared = { createdAt: YESTERDAY, skillId: first.skillId, userId };

    const [own] = await Promise.all([
      playableMistakeFixture(shared),
      playableMistakeFixture(shared),
      found(prisma.orm.public.Chapter.where({ id: chapterId }).updateAll({ targetLanguage: "en" })),
    ]);

    await found(
      prisma.orm.public.Item.where({ id: own.itemId ?? "" }).updateAll({ organizationId }),
    );

    mockSiteSession({ organizationId, userId });

    const view = await getLanguageUnitView({ chapterId });

    expect(view.status === "ready" ? view.unit.mistakes.map(({ id }) => id) : view).toStrictEqual([
      own.id,
    ]);
  });
});
