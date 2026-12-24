import { randomUUID } from "node:crypto";
import { countRows, found, prisma } from "@zoonk/db";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { pickInMistake } from "../_test-utils/shown-choice";
import { interceptQueries } from "../learner/_test-utils/intercept-queries";
import { answerMistakePractice } from "./answer-mistake-practice";
import { finishMistakePractice } from "./finish-mistake-practice";
import { getMistakePractice } from "./get-mistake-practice";
import { listCurrentUserMistakes } from "./list-current-user-mistakes";

async function prepare() {
  const [user, skill, lesson] = await Promise.all([
    userFixture(),
    skillFixture(),
    libraryLessonFixture({ summary: { ideas: [{ text: "Use the past tense." }] } }),
  ]);

  await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });
  mockSession(user.id);

  const add = async (index: number) => {
    const item = await itemFixture({ content: choiceItemContent(), skillId: skill.id });

    return mistakeFixture({
      cause: "gap",
      createdAt: new Date(Date.UTC(2026, 0, 1, index)),
      itemId: item.id,
      skillId: skill.id,
      userId: user.id,
    });
  };

  await Promise.all([1, 2, 3, 4, 5].map((index) => add(index)));
  return { add, skill, user };
}

async function read(blockId?: string) {
  const result = await getMistakePractice({ blockId, includeAllFormats: true, timeZone: "UTC" });

  if (result.status !== "ready") {
    throw new Error(result.status);
  }

  return result;
}

async function answer(batch: Awaited<ReturnType<typeof read>>, right: boolean, blockId?: string) {
  const { mistakeId, questions, showing } = batch.practice[0]!;

  return answerMistakePractice({
    input: {
      answer: await pickInMistake({ mistakeId, right }),
      attemptId: randomUUID(),
      durationMs: 1000,
      itemId: questions[0]!.itemId,
      run: {
        answerIds: batch.progress?.flatMap(({ answerId }) => answerId ?? []) ?? [],
        blockId,
        roundId: batch.roundId,
      },
      showing,
      timeZone: "UTC",
    },
    mistakeId,
  });
}

describe("mistake practice round", () => {
  it("restores the first correction on another device and finishes all five answers as one activity", async () => {
    const { user } = await prepare();
    const first = await read();

    expect(first.practice).toHaveLength(5);

    await expect(answer(first, true)).resolves.toMatchObject({
      feedback: { fixed: true },
      status: "ready",
    });

    const resumed = await read();

    expect(resumed.progress).toMatchObject([{ fixed: 1, verdict: "right" }]);
    expect(resumed.practice).toHaveLength(4);

    await answer(resumed, false);
    await answer(await read(), false);
    await answer(await read(), false);
    await answer(await read(), false);
    const done = await read();

    expect(done.practice).toHaveLength(0);

    expect(done.progress.map((entry) => entry.verdict)).toStrictEqual([
      "right",
      "wrong",
      "wrong",
      "wrong",
      "wrong",
    ]);

    const finish = {
      answerIds: done.progress.slice(1).flatMap(({ answerId }) => answerId ?? []),
      ended: true,
      roundId: done.roundId,
      timeZone: "UTC",
    };

    await expect(finishMistakePractice(finish)).resolves.toMatchObject({
      result: {
        correct: 1,
        story: {
          beats: expect.arrayContaining([
            expect.objectContaining({
              correct: 1,
              marks: ["right", "wrong", "wrong", "wrong", "wrong"],
              mistakesFixed: 1,
              total: 5,
            }),
          ]),
        },
        total: 5,
      },
    });

    await expect(
      countRows(
        prisma.orm.public.LearningEvent.where({ lessonKind: "mistakePractice", userId: user.id }),
      ),
    ).resolves.toBe(1);

    await expect(read()).resolves.toMatchObject({ progress: [] });
  });

  it("opens a lesson's ideas only once and keeps them for Explain", async () => {
    await prepare();
    const { practice } = await read();

    expect(practice.map((entry) => entry.ideasFirst)).toStrictEqual([
      true,
      false,
      false,
      false,
      false,
    ]);

    expect(practice[1]?.drill.lesson?.ideas).toStrictEqual(["Use the past tense."]);
  });

  it("keeps the retired question in history and removes it from the work owed", async () => {
    await prepare();
    const first = await read();
    const retired = first.practice[0]!;

    await found(
      prisma.orm.public.Item.where({ id: retired.questions[0]!.itemId }).updateAll({
        retiredAt: new Date(),
      }),
    );

    const list = { limit: 10, offset: 0 };

    await expect(listCurrentUserMistakes({ ...list, status: "open" })).resolves.toMatchObject({
      counts: { fixed: 0, open: 4, unavailable: 1 },
    });

    await expect(
      listCurrentUserMistakes({ ...list, status: "unavailable" }),
    ).resolves.toMatchObject({
      mistakes: [{ id: retired.mistakeId, practiceAvailable: false, snapshot: retired.snapshot }],
    });
  });

  it("does not substitute another miss when a pending question retires", async () => {
    const { add } = await prepare();
    const batch = await read();
    await answer(batch, false);
    await add(6);

    await found(
      prisma.orm.public.Item.where({ id: batch.practice[1]!.questions[0]!.itemId }).updateAll({
        retiredAt: new Date(),
      }),
    );

    const resumed = await read();

    expect(resumed.practice.map(({ mistakeId }) => mistakeId)).toStrictEqual(
      batch.practice.slice(2).map(({ mistakeId }) => mistakeId),
    );

    expect(resumed.progress).toMatchObject([{ verdict: "wrong" }]);
    expect(resumed.practice[0]?.ideasFirst).toBe(false);
  });

  it("lets just one device start the round and record each step", async () => {
    const { user } = await prepare();
    const [left, right] = await Promise.all([read(), read()]);

    await expect(
      countRows(prisma.orm.public.MistakePracticeRound.where({ userId: user.id })),
    ).resolves.toBe(0);

    const first = await Promise.all([answer(left, false), answer(right, false)]);

    expect(first.filter(({ status }) => status === "ready")).toHaveLength(1);

    const resumed = await read();
    const next = await Promise.all([answer(resumed, false), answer(resumed, false)]);

    expect(next.filter(({ status }) => status === "ready")).toHaveLength(1);

    const current = await read();

    expect(current.progress).toHaveLength(2);
    await expect(countRows(prisma.orm.public.Attempt.where({ userId: user.id }))).resolves.toBe(2);
  });

  it("continues a Today block with one question left after another retired", async () => {
    const { user } = await prepare();
    const notebook = await read();
    const session = await studySessionFixture({ userId: user.id });

    const block = await studySessionBlockFixture({
      kind: "review",
      payload: { mistakeIds: notebook.practice.slice(0, 3).map(({ mistakeId }) => mistakeId) },
      sessionId: session.id,
      status: "active",
    });

    const start = await read(block.id);
    await answer(start, true, block.id);

    await found(
      prisma.orm.public.Item.where({ id: start.practice[1]!.questions[0]!.itemId }).updateAll({
        retiredAt: new Date(),
      }),
    );

    const next = await read(block.id);

    expect(next.progress).toMatchObject([{ fixed: 1, verdict: "right" }]);

    expect(next.practice.map(({ mistakeId }) => mistakeId)).toStrictEqual([
      start.practice[2]!.mistakeId,
    ]);

    await expect(read()).resolves.toMatchObject({ progress: [] });

    await answer(next, false, block.id);
    const done = await read(block.id);

    expect(done.practice).toHaveLength(0);
    expect(done.progress.map(({ verdict }) => verdict)).toStrictEqual(["right", "wrong"]);

    await expect(
      finishMistakePractice({
        answerIds: [],
        blockId: block.id,
        ended: true,
        roundId: done.roundId,
        timeZone: "UTC",
      }),
    ).resolves.toMatchObject({ result: { correct: 1, total: 2 }, status: "ready" });

    await expect(
      prisma.orm.public.StudySessionBlock.where({ id: block.id }).first(),
    ).resolves.toMatchObject({ status: "completed" });
  });

  it("keeps a skill visit separate and starts fresh on the next local day", async () => {
    const { skill, user } = await prepare();
    const first = await read();
    await answer(first, false);

    await expect(
      getMistakePractice({ includeAllFormats: true, skillId: skill.id, timeZone: "UTC" }),
    ).resolves.toMatchObject({ progress: [] });

    await found(
      prisma.orm.public.MistakePracticeRound.where({
        id: first.roundId,
        userId: user.id,
      }).updateAll({ localDate: new Date("2001-01-01") }),
    );

    const fresh = await read();

    expect(fresh.progress).toHaveLength(0);
    expect(fresh.practice[0]?.ideasFirst).toBe(true);
    await expect(answer(fresh, false)).resolves.toMatchObject({ status: "ready" });
    await expect(read()).resolves.toMatchObject({ roundId: fresh.roundId });
  });

  it("keeps a committed verdict when counting it is interrupted", async () => {
    const { user } = await prepare();
    const first = await read();

    const failure = { left: 1 };

    const restore = interceptQueries(({ run, text }) => {
      if (
        failure.left > 0 &&
        /^SELECT[\s\S]* FROM "public"\."spoken_takes"/u.test(text) &&
        !text.endsWith("LIMIT 1")
      ) {
        failure.left -= 1;
        return Promise.reject(new Error("Connection lost"));
      }

      return run();
    });

    try {
      await expect(answer(first, true)).resolves.toMatchObject({ status: "ready" });
    } finally {
      restore();

      expect(failure.left).toBe(0);
    }

    await expect(
      countRows(
        prisma.orm.public.LearningEvent.where({ lessonKind: "mistakePractice", userId: user.id }),
      ),
    ).resolves.toBe(0);

    const resumed = await read();

    expect(resumed.progress).toMatchObject([{ verdict: "right" }]);

    await answer(resumed, false);

    await expect(
      prisma.orm.public.LearningEvent.where({
        lessonKind: "mistakePractice",
        userId: user.id,
      }).all(),
    ).resolves.toMatchObject([{ correctAnswers: 1, incorrectAnswers: 1 }]);
  });
});
