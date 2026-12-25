import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { attemptFixture, mistakeFixture } from "@zoonk/testing/fixtures/learner";
import {
  chapterSkillFixture,
  courseChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { mockSession } from "../_test-utils/mock-session";
import { pickInMistake, shownOptionTexts } from "../_test-utils/shown-choice";
import { trackServerEvent } from "../analytics/server";
import { learnerGoalFixture } from "../learner/_test-utils/learner-goal";
import { updateMemoryFromActivity } from "../memory/update-memory-from-activity";
import { parseSessionItem, toSessionQuestion } from "../sessions/_utils/session-items";
import { parseLessonQuestionContextSnapshot } from "./_utils/context-snapshot-schema";
import { claimLessonQuestionAnswer } from "./answer-lifecycle";
import { type LessonQuestionContextInput } from "./contract";
import { createLessonQuestion } from "./create-lesson-question";
import { getLessonQuestionThread } from "./get-lesson-question-thread";

vi.mock("../memory/update-memory-from-activity", () => ({ updateMemoryFromActivity: vi.fn() }));

async function practiceQuestion() {
  const user = await userFixture();

  const { chapters, goal, skills } = await learnerGoalFixture({
    fightsDone: true,
    itemsPerSkill: 0,
    rounds: [1],
    userId: user.id,
  });

  const item = await itemFixture({
    content: choiceItemContent("Which number is even?"),
    skillId: skills[0]?.id ?? "",
  });

  const mistake = await mistakeFixture({ itemId: item.id, skillId: item.skillId, userId: user.id });

  mockSession(user.id);
  return { chapter: chapters[0], goal, item, mistake, user };
}

function ask({
  context,
  itemId,
  question = "Can you give me a hint?",
}: {
  context: LessonQuestionContextInput;
  itemId: string;
  question?: string;
}) {
  return createLessonQuestion({
    input: { context, question, requestId: randomUUID() },
    target: { itemId, kind: "item" },
  });
}

function askedId(result: Awaited<ReturnType<typeof ask>>) {
  return result.status === "created" ? result.question.id : "";
}

async function askAnswered({ answer, ...asked }: Parameters<typeof ask>[0] & { answer: string }) {
  const questionId = askedId(await ask(asked));

  await db
    .update(tables.lessonQuestions)
    .set({ answer, status: "completed" })
    .where(eq(tables.lessonQuestions.id, questionId));

  return questionId;
}

async function claimedHistory(questionId: string) {
  const claimed = await claimLessonQuestionAnswer({ questionId });

  if (claimed.status !== "ready") {
    throw new Error(`Expected a claimed answer, received ${claimed.status}`);
  }

  return claimed.claim.priorTurns;
}

async function missQuestion({
  itemId,
  mistakeId,
  userId,
}: {
  itemId: string;
  mistakeId: string;
  userId: string;
}) {
  const answer = await pickInMistake({ mistakeId, right: false });
  return attemptFixture({ answer, isCorrect: false, itemId, userId });
}

async function askedScreen(result: Awaited<ReturnType<typeof ask>>) {
  const stored = foundRow(
    await db.query.lessonQuestions.findFirst({ where: { id: askedId(result) } }),
  );

  const snapshot = parseLessonQuestionContextSnapshot(stored.contextSnapshot);

  return "screen" in snapshot ? snapshot.screen : null;
}

describe("asking the buddy about a session's or practice's question", () => {
  beforeEach(() => {
    vi.mocked(updateMemoryFromActivity).mockResolvedValue([]);
    mockSession(null);
  });

  it.each([true, false])(
    "writes at practitioner depth only for items the primary course teaches (in field: %s)",
    async (inField) => {
      const [{ chapter, goal, item }, field] = await Promise.all([
        practiceQuestion(),
        courseFixture(),
      ]);

      if (!chapter) {
        throw new Error("Expected the skill's teaching chapter.");
      }

      await Promise.all([
        db
          .update(tables.goals)
          .set({ audienceChoice: "practitioner", primaryCourseId: field.id })
          .where(eq(tables.goals.id, goal.id)),
        chapterSkillFixture({ chapterId: chapter.id, skillId: item.skillId }),
        inField ? courseChapterFixture({ chapterId: chapter.id, courseId: field.id }) : null,
      ]);

      const question = await ask({ context: { answered: false, kind: "item" }, itemId: item.id });

      await expect(
        claimLessonQuestionAnswer({ questionId: askedId(question) }),
      ).resolves.toMatchObject({
        claim: { practitioner: inField, shareAnswer: false },
        status: "ready",
      });
    },
  );

  it("shows the question without its answer before the check, and the learner's answer after it", async () => {
    const { item, user } = await practiceQuestion();
    const flush = runDeferredWork();

    const before = await ask({ context: { answered: false, kind: "item" }, itemId: item.id });
    await flush();

    expect(before).toMatchObject({ question: { context: { kind: "item" } }, status: "created" });

    await expect(askedScreen(before)).resolves.toStrictEqual({
      answer: null,
      language: item.language,
      question: {
        format: "multipleChoice",
        options: shownOptionTexts({ blockId: "", item }),
        text: "Which number is even?",
      },
      scope: { kind: "item" },
      set: null,
      skill: expect.any(String),
      version: 1,
    });

    expect(trackServerEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Tutor Asked",
        properties: { item_id: item.id, scope: "item" },
      }),
    );

    await db
      .update(tables.lessonQuestions)
      .set({ answer: "Even numbers end in 0, 2, 4, 6 or 8.", status: "completed" })
      .where(matching.lessonQuestions({ thread: { userId: user.id } }));

    await attemptFixture({
      answer: { selectedIndex: 1 },
      isCorrect: false,
      itemId: item.id,
      userId: user.id,
    });

    const after = await ask({ context: { answered: true, kind: "item" }, itemId: item.id });

    await expect(askedScreen(after)).resolves.toMatchObject({
      answer: { correctAnswer: "Right answer", isCorrect: false, learnerAnswer: null },
    });

    await expect(
      getLessonQuestionThread({ target: { itemId: item.id, kind: "item" } }),
    ).resolves.toMatchObject({ status: "ready", thread: { questions: [{}, {}] } });

    await expect(
      db.query.lessonQuestionThreads.findMany({ where: { userId: user.id } }),
    ).resolves.toMatchObject([{ itemId: item.id, kind: "item" }]);
  });

  it("leaves what the buddy said about an earlier answer out of a hint's history until it's checked again", async () => {
    const { item, mistake, user } = await practiceQuestion();

    await askAnswered({
      answer: "Even numbers end in 0, 2, 4, 6 or 8.",
      context: { answered: false, kind: "item" },
      itemId: item.id,
    });

    await missQuestion({ itemId: item.id, mistakeId: mistake.id, userId: user.id });

    await askAnswered({
      answer: "The right answer is the first one.",
      context: { answered: true, kind: "item" },
      itemId: item.id,
      question: "Why was I wrong?",
    });

    const hint = askedId(
      await ask({
        context: { answered: false, kind: "item" },
        itemId: item.id,
        question: "Another hint?",
      }),
    );

    await expect(claimedHistory(hint)).resolves.toStrictEqual([
      { answer: "Even numbers end in 0, 2, 4, 6 or 8.", question: "Can you give me a hint?" },
    ]);

    await db
      .update(tables.lessonQuestions)
      .set({ answer: "Look at the last digit.", status: "completed" })
      .where(eq(tables.lessonQuestions.id, hint));

    const afterRetry = askedId(
      await ask({
        context: { answered: true, kind: "item" },
        itemId: item.id,
        question: "So it's the last digit?",
      }),
    );

    await expect(claimedHistory(afterRetry)).resolves.toStrictEqual([
      { answer: "Even numbers end in 0, 2, 4, 6 or 8.", question: "Can you give me a hint?" },
      { answer: "The right answer is the first one.", question: "Why was I wrong?" },
      { answer: "Look at the last digit.", question: "Another hint?" },
    ]);
  });

  it("quotes a match answer only in the block that showed it", async () => {
    const { item: practice, user } = await practiceQuestion();
    const pairs = ["A", "B", "C", "D"].map((left) => ({ left, right: `${left} side` }));

    const item = await itemFixture({
      content: { pairs, question: "Match each letter to its side.", reason: "Letters." },
      format: "matchPairs",
      skillId: practice.skillId,
    });

    const session = await studySessionFixture({ userId: user.id });

    const block = await studySessionBlockFixture({
      kind: "review",
      payload: { itemIds: [item.id] },
      sessionId: session.id,
    });

    const parsed = parseSessionItem(item);

    if (!parsed) {
      throw new Error("The match item should parse");
    }

    const shown = toSessionQuestion({ blockId: block.id, item: parsed }).right ?? [];
    const matches = pairs.map((pair) => shown.indexOf(pair.right));

    await attemptFixture({
      answer: { matches },
      itemId: item.id,
      studySessionId: session.id,
      userId: user.id,
    });

    const solved = "A → A side; B → B side; C → C side; D → D side";

    await expect(
      askedScreen(
        await ask({
          context: { answered: true, blockId: block.id, kind: "item" },
          itemId: item.id,
        }),
      ),
    ).resolves.toMatchObject({
      answer: { correctAnswer: solved, isCorrect: true, learnerAnswer: solved },
    });

    await db
      .update(tables.lessonQuestions)
      .set({ answer: "Each letter goes with its own side.", status: "completed" })
      .where(matching.lessonQuestions({ thread: { userId: user.id } }));

    await expect(
      askedScreen(await ask({ context: { answered: true, kind: "item" }, itemId: item.id })),
    ).resolves.toMatchObject({
      answer: { correctAnswer: solved, isCorrect: true, learnerAnswer: null },
    });
  });

  it("keeps a checkpoint's questions out until the learner finishes it, even from practice", async () => {
    const { item, user } = await practiceQuestion();
    const session = await studySessionFixture({ userId: user.id });

    const boss = await studySessionBlockFixture({
      kind: "checkpoint",
      payload: {
        checkpoint: { kind: "boss", mock: false, passMark: 70, timeLimitMinutes: null },
        itemIds: [item.id],
      },
      sessionId: session.id,
      status: "active",
    });

    const inBoss = { answered: false, blockId: boss.id, kind: "item" } as const;
    const inPractice = { answered: false, kind: "item" } as const;

    await expect(ask({ context: inBoss, itemId: item.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(ask({ context: inPractice, itemId: item.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    await db
      .update(tables.studySessionBlocks)
      .set({ completedAt: new Date(), finishedOn: session.localDate, status: "completed" })
      .where(eq(tables.studySessionBlocks.id, boss.id));

    await expect(ask({ context: inBoss, itemId: item.id })).resolves.toMatchObject({
      status: "created",
    });
  });
});
