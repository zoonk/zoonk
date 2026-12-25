import { randomUUID } from "node:crypto";
import { gradeTypedAnswer } from "@zoonk/ai/tasks/grading/grade-typed-answer";
import { inspectSketch } from "@zoonk/ai/tasks/grading/sketch-feedback";
import { giveWritingFeedback } from "@zoonk/ai/tasks/grading/writing-feedback";
import { transcribeSpeech } from "@zoonk/ai/tasks/language/transcribe-speech";
import { type Filter, db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import {
  activityContentFixtures,
  engineModeFixtures,
  writtenPracticeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { languageLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { ONE_SECOND_RECORDING } from "@zoonk/testing/fixtures/recordings";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { settleWithin } from "@zoonk/utils/timeout";
import sharp from "sharp";
import { assert, describe, expect, it, vi } from "vitest";
import { linkGuestAccount } from "../../../auth/src/guests/link-guest-account";
import { useIsolatedBudgetDay } from "../_test-utils/isolated-budget-day";
import { mockSession } from "../_test-utils/mock-session";
import { getUsagePeriodStarts } from "../entitlements/_utils/usage-periods";
import { GUEST_DAILY_SPEND_BUDGET_MICROS, getUsageRule } from "../entitlements/limits";
import { applyLevelEvidence } from "../language/levels/skill-level-rules";
import { validateWrittenActivity } from "../library/activities/validate-activity";
import { generatedProvenance } from "../library/items/_test-utils/generated-items";
import { readUploadedBlob } from "../library/sources/upload-blob";
import { answerMistakePractice } from "../mistakes/answer-mistake-practice";
import { getMistakePractice } from "../mistakes/get-mistake-practice";
import { lessonPlace } from "./_test-utils/lesson-place";
import { lessonRunFixture } from "./_test-utils/lesson-run-fixture";
import { setupPlayableLesson, stepOfKind } from "./_test-utils/playable-lesson-setup";
import { readRodAnswer } from "./_test-utils/rod-answer";
import { typedGrade } from "./_test-utils/typed-grade";
import { savePracticeAnswer } from "./_utils/answer-recording";
import { checkLessonStep } from "./check-lesson-step";
import { completeLibraryLesson } from "./complete-library-lesson";
import { type LessonStepAnswer } from "./contract";
import { getLessonVisit } from "./get-lesson-progress";
import { getPlayableLibraryLesson } from "./get-playable-library-lesson";
import { startLibraryLesson } from "./start-library-lesson";
import type * as SkillLevelRules from "../language/levels/skill-level-rules";
import type * as Timeout from "@zoonk/utils/timeout";

// Fail just the write after the assist has succeeded, keeping the real claim and replay.
vi.mock("../library/sources/upload-blob", { spy: true });
vi.mock("./_utils/answer-recording", { spy: true });

vi.mock("@zoonk/utils/timeout", async (importOriginal) => {
  const actual = await importOriginal<typeof Timeout>();
  return { ...actual, settleWithin: vi.fn(actual.settleWithin) };
});

vi.mock("../language/levels/skill-level-rules", async (importOriginal) => {
  const actual = await importOriginal<typeof SkillLevelRules>();
  return { ...actual, applyLevelEvidence: vi.fn(actual.applyLevelEvidence) };
});

async function setupRun(options?: Parameters<typeof setupPlayableLesson>[0]) {
  const setup = await setupPlayableLesson(options);
  const run = await lessonRunFixture({ lessonId: setup.lesson.id, userId: setup.user.id });
  return { ...setup, run };
}

function check({
  answer,
  attemptId,
  runId,
  stepId,
  usedHelp,
}: {
  answer: LessonStepAnswer;
  attemptId?: string;
  runId: string;
  stepId: string;
  usedHelp?: boolean;
}) {
  return checkLessonStep({
    input: { answer, attemptId, durationMs: 8000, runId, timeZone: "UTC", usedHelp },
    stepId,
  });
}

async function setupSentenceOrderRun() {
  const [user, { lesson, sentence, steps }] = await Promise.all([
    userFixture(),
    languageLessonFixture({
      sentenceText: "Yesterday the bus arrived.",
      sentenceTranslation: "Ontem o ônibus chegou.",
    }),
  ]);

  await db
    .update(tables.lessonSentences)
    .set({
      otherSentenceOrders: ["The bus arrived yesterday."],
      otherTranslationOrders: ["O ônibus chegou ontem."],
    })
    .where(matching.lessonSentences({ lessonId: lesson.id, sentenceId: sentence.id }));

  const run = await lessonRunFixture({ lessonId: lesson.id, userId: user.id });
  mockSession(user.id);
  return { run, steps, user };
}

async function whileLearnerLocked<T>({
  userId,
  waiters,
  writes,
}: {
  userId: string;
  waiters: number;
  writes: () => Promise<T>;
}): Promise<T> {
  const holder = Promise.withResolvers<number>();
  const release = Promise.withResolvers<null>();

  const holding = db.transaction(
    async (tx) => {
      const { pid } = foundRow(
        (await tx.execute<{ pid: number }>(sql`SELECT pg_backend_pid() AS pid`)).rows,
      );

      await tx.execute(sql`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`);
      holder.resolve(pid);
      await release.promise;
    },
    { timeoutMs: 30_000 },
  );

  const pid = await holder.promise;
  const result = writes();

  await vi.waitFor(
    async () => {
      // PostgreSQL queues later row waiters behind the first, so traverse the full wait chain.
      const { count } = foundRow(
        (
          await db.execute<{ count: number }>(sql`
        WITH RECURSIVE waiting(pid) AS (
          SELECT pid FROM pg_stat_activity WHERE ${pid}::int = ANY(pg_blocking_pids(pid))
          UNION
          SELECT activity.pid FROM pg_stat_activity AS activity
          JOIN waiting ON waiting.pid = ANY(pg_blocking_pids(activity.pid))
        )
        SELECT count(*)::int AS count FROM waiting
      `)
        ).rows,
      );

      expect(count).toBe(waiters);
    },
    { interval: 20, timeout: 10_000 },
  );

  release.resolve(null);
  await holding;
  return result;
}

describe(checkLessonStep, () => {
  it("doesn't record or claim a model grade for a new answer after a right answer", async () => {
    const { lesson, run, steps, user } = await setupRun();
    const session = await studySessionFixture({ userId: user.id });
    await studySessionBlockFixture({ lessonId: lesson.id, sessionId: session.id });

    await db
      .update(tables.learningEvents)
      .set({ contentIds: { lessonId: lesson.id, studySessionId: session.id } })
      .where(eq(tables.learningEvents.id, run.id));

    const stepId = stepOfKind(steps, "typedAnswer").id;
    const attemptId = randomUUID();

    const accepted = {
      kind: "typedAnswer",
      text: "it shows where the electron is likely to be.",
    } as const;

    vi.mocked(gradeTypedAnswer).mockResolvedValueOnce(
      typedGrade({ feedback: "Both ideas are there.", isCorrect: true, score: 1 }),
    );

    const first = await check({ answer: accepted, attemptId, runId: run.id, stepId });

    const before = await Promise.all([
      db.query.attempts.findMany({ where: { userId: user.id } }),
      db.query.mistakes.findMany({ where: { userId: user.id } }),
      db.query.learnerSkills.findMany({ where: { userId: user.id } }),
      db.query.modelGrades.findMany({ where: { userId: user.id } }),
    ]);

    const refused = await check({
      answer: { kind: "typedAnswer", text: "Because it's probably around there" },
      attemptId: randomUUID(),
      runId: run.id,
      stepId,
    });

    expect(refused).toMatchObject({
      result: {
        checked: false,
        correctAnswer: expect.any(String),
        savedMistake: false,
        score: null,
      },
      status: "checked",
    });

    expect(gradeTypedAnswer).toHaveBeenCalledOnce();

    await expect(
      check({ answer: accepted, attemptId, runId: run.id, stepId }),
    ).resolves.toMatchObject({ result: { isCorrect: true, score: 1 }, status: first.status });

    const after = await Promise.all([
      db.query.attempts.findMany({ where: { userId: user.id } }),
      db.query.mistakes.findMany({ where: { userId: user.id } }),
      db.query.learnerSkills.findMany({ where: { userId: user.id } }),
      db.query.modelGrades.findMany({ where: { userId: user.id } }),
    ]);

    expect(after).toStrictEqual(before);
  });

  it("keeps a right answer across unfinished sittings and records again after completion", async () => {
    const { lesson, run, steps, user } = await setupRun();
    const stepId = stepOfKind(steps, "check").id;
    const answer = { kind: "check", optionId: "likely" } as const;
    await check({ answer, runId: run.id, stepId });
    vi.useFakeTimers({ now: new Date(Date.now() + 3_600_000), toFake: ["Date"] });

    try {
      const next = await lessonRunFixture({ lessonId: lesson.id, userId: user.id });

      await expect(
        check({ answer: { kind: "check", optionId: "size" }, runId: next.id, stepId }),
      ).resolves.toMatchObject({
        result: { isCorrect: false, savedMistake: false },
        status: "checked",
      });

      await expect(
        db.$count(tables.attempts, matching.attempts({ stepId, userId: user.id })),
      ).resolves.toBe(1);

      await expect(db.$count(tables.mistakes, eq(tables.mistakes.userId, user.id))).resolves.toBe(
        0,
      );

      await db
        .update(tables.learningEvents)
        .set({ endedAt: new Date() })
        .where(eq(tables.learningEvents.id, next.id));

      vi.setSystemTime(new Date(Date.now() + 3_600_000));
      const fresh = await lessonRunFixture({ lessonId: lesson.id, userId: user.id });
      await check({ answer, runId: fresh.id, stepId });

      await expect(
        db.$count(tables.attempts, matching.attempts({ stepId, userId: user.id })),
      ).resolves.toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each(["likely", "path"])(
    "records a miss, self-correction and retry, then refuses a fourth answer (%s)",
    async (optionId) => {
      const { lesson, run, steps, user } = await setupRun();
      const stepId = stepOfKind(steps, "check").id;
      await check({ answer: { kind: "check", optionId: "size" }, runId: run.id, stepId });
      await check({ answer: { kind: "check", optionId: "path" }, runId: run.id, stepId });
      const next = await lessonRunFixture({ lessonId: lesson.id, userId: user.id });
      const attemptId = randomUUID();
      const answer = { kind: "check", optionId } as const;
      const third = await check({ answer, attemptId, runId: next.id, stepId });

      await expect(
        check({
          answer: { kind: "check", optionId: "size" },
          attemptId: randomUUID(),
          runId: next.id,
          stepId,
        }),
      ).resolves.toMatchObject({ result: { isCorrect: false, savedMistake: false } });

      await expect(check({ answer, attemptId, runId: next.id, stepId })).resolves.toStrictEqual(
        third,
      );

      await expect(
        db.$count(tables.attempts, matching.attempts({ stepId, userId: user.id })),
      ).resolves.toBe(3);
    },
  );

  it("records only one of two concurrent right answers with different ids", async () => {
    const { run, steps, user } = await setupRun();
    const stepId = stepOfKind(steps, "check").id;
    const answer = { kind: "check", optionId: "likely" } as const;

    const outcomes = await whileLearnerLocked({
      userId: user.id,
      waiters: 2,
      writes: () =>
        Promise.all([
          check({ answer, attemptId: randomUUID(), runId: run.id, stepId }),
          check({ answer, attemptId: randomUUID(), runId: run.id, stepId }),
        ]),
    });

    expect(outcomes).toMatchObject([
      { result: { isCorrect: true, savedMistake: false }, status: "checked" },
      { result: { isCorrect: true, savedMistake: false }, status: "checked" },
    ]);

    await expect(
      db.$count(tables.attempts, matching.attempts({ stepId, userId: user.id })),
    ).resolves.toBe(1);
  });

  it("grades a repeated id once while it's checked, and replays it after a different right answer", async () => {
    const { run, steps, user } = await setupRun();
    const stepId = stepOfKind(steps, "typedAnswer").id;
    const attemptId = randomUUID();
    const entered = Promise.withResolvers<null>();
    const release = Promise.withResolvers<null>();

    vi.mocked(gradeTypedAnswer)
      .mockImplementationOnce(async () => {
        entered.resolve(null);
        await release.promise;
        return typedGrade({ feedback: "Try again.", isCorrect: false, score: 0.4 });
      })
      .mockResolvedValueOnce(typedGrade({ feedback: "Right.", isCorrect: true, score: 1 }));

    const answer = { kind: "typedAnswer", text: "Because it's probably around there" } as const;
    const first = check({ answer, attemptId, runId: run.id, stepId });
    await entered.promise;

    await expect(check({ answer, attemptId, runId: run.id, stepId })).resolves.toStrictEqual({
      status: "retryable",
    });

    release.resolve(null);
    await first;

    await check({
      answer: { kind: "typedAnswer", text: "We only know where it probably is" },
      attemptId: randomUUID(),
      runId: run.id,
      stepId,
    });

    await expect(check({ answer, attemptId, runId: run.id, stepId })).resolves.toMatchObject({
      result: { isCorrect: false, savedMistake: true, score: 0.4 },
      status: "checked",
    });

    await expect(
      db.$count(tables.attempts, matching.attempts({ stepId, userId: user.id })),
    ).resolves.toBe(2);

    expect(gradeTypedAnswer).toHaveBeenCalledTimes(2);
  });

  it("saves measured code output and replays the check after its code run is gone", async () => {
    const fixture = activityContentFixtures.codeRunner;
    const content = { ...fixture, fields: { ...fixture.fields, language: "java" } };

    const { run, steps, user } = await setupRun({ steps: [{ content, kind: "activity" }] });
    const stepId = stepOfKind(steps, "activity").id;
    const codeRunId = randomUUID();

    await db
      .insert(tables.codeRuns)
      .values({
        finishedAt: new Date(),
        id: codeRunId,
        language: "java",
        output: fixture.fields.expectedOutput,
        requestId: randomUUID(),
        sandboxName: `run-${codeRunId}`,
        startedAt: new Date(),
        stop: "done",
        userId: user.id,
      });

    const attemptId = randomUUID();
    const input = { attemptId, runId: run.id, stepId };
    const answer = { kind: "output", output: "Forged output", runId: codeRunId } as const;

    await expect(check({ ...input, answer: { answer, kind: "activity" } })).resolves.toMatchObject({
      result: { isCorrect: true },
      status: "checked",
    });

    await expect(
      db.query.attempts.findFirst({ where: { stepId, userId: user.id } }),
    ).resolves.toMatchObject({
      answer: { answer: { ...answer, output: fixture.fields.expectedOutput }, kind: "activity" },
      isCorrect: true,
    });

    await db.delete(tables.codeRuns).where(eq(tables.codeRuns.id, codeRunId));

    await expect(check({ ...input, answer: { answer, kind: "activity" } })).resolves.toMatchObject({
      result: { isCorrect: true },
      status: "checked",
    });
  });

  it("records answers of a run started from a session with that session", async () => {
    const { lesson, steps, user } = await setupPlayableLesson();
    const session = await studySessionFixture({ userId: user.id });
    await studySessionBlockFixture({ lessonId: lesson.id, sessionId: session.id });

    const run = await lessonRunFixture({
      lessonId: lesson.id,
      studySessionId: session.id,
      userId: user.id,
    });

    const step = stepOfKind(steps, "check");

    await check({ answer: { kind: "check", optionId: "likely" }, runId: run.id, stepId: step.id });

    await expect(
      db.query.attempts.findFirst({ where: { stepId: step.id, userId: user.id } }).then(foundRow),
    ).resolves.toMatchObject({ studySessionId: session.id });
  });

  it("saves a wrong answer to the mistakes notebook with the question and the why", async () => {
    const { run, steps, user } = await setupRun();
    const step = stepOfKind(steps, "check");

    const outcome = await check({
      answer: { kind: "check", optionId: "size" },
      runId: run.id,
      stepId: step.id,
    });

    expect(outcome).toMatchObject({
      result: {
        correctAnswer: "Where the electron is most likely to be found",
        feedback: "The cloud is far bigger than the electron. It maps chances, not size.",
        isCorrect: false,
        savedMistake: true,
      },
      status: "checked",
    });

    const mistake = foundRow(await db.query.mistakes.findFirst({ where: { userId: user.id } }));

    expect(mistake).toMatchObject({
      snapshot: {
        answer: "The electron's size",
        correctAnswer: "Where the electron is most likely to be found",
        format: "check",
        question: 'What does the electron "cloud" show?',
      },
      status: "open",
      stepId: step.id,
    });
  });

  it("closes a guided practice on its first answer and brings back only the screens missed", async () => {
    const practice = validateWrittenActivity(writtenPracticeFixtures.plants);
    assert(practice.ok);

    const { run, steps, user } = await setupRun({
      steps: [{ content: practice.content, kind: "activity" }],
    });

    const { id: stepId } = stepOfKind(steps, "activity");

    const send = (presses: Record<string, string[]>) =>
      check({
        answer: {
          answer: {
            kind: "turns",
            turns: Object.entries(presses).map(([id, pressed]) => ({
              id,
              presses: pressed,
              shown: false,
            })),
          },
          kind: "activity",
        },
        runId: run.id,
        stepId,
      });

    const right = {
      "case:basil": ["water"],
      "case:fern": ["wait"],
      "case:ivy": ["water"],
      "case:lily": ["wait"],
    };

    const missed = { ...right, "case:basil": ["wait", "water"], "case:fern": ["water", "wait"] };

    await expect(send(missed)).resolves.toMatchObject({
      result: { isCorrect: false, savedMistake: true, score: 0.5 },
    });

    await send(right);

    // The same practice still open in an app from before turns, which sends the tool's own answer.
    await check({
      answer: {
        answer: {
          kind: "assignment",
          pairs: { basil: "water", fern: "wait", ivy: "water", lily: "wait" },
        },
        kind: "activity",
      },
      runId: run.id,
      stepId,
    });

    await expect(
      db.$count(tables.attempts, matching.attempts({ stepId, userId: user.id })),
    ).resolves.toBe(1);

    await db
      .update(tables.mistakes)
      .set({ missedAt: new Date(Date.now() - MS_PER_DAY) })
      .where(eq(tables.mistakes.userId, user.id));

    const notebook = await getMistakePractice({ includeAllFormats: true, timeZone: "UTC" });
    assert(notebook.status === "ready");

    const [entry] = notebook.practice;
    const asked = entry?.lesson?.step.kind === "activity" ? entry.lesson.step.guide?.turns : null;

    expect(asked?.map(({ id }) => id)).toStrictEqual(["case:fern", "case:basil"]);

    await answerMistakePractice({
      input: {
        answer: {
          answer: {
            kind: "turns",
            turns: [
              { id: "case:fern", presses: ["wait"], shown: true },
              { id: "case:basil", presses: ["water"], shown: false },
            ],
          },
          kind: "activity",
        },
        attemptId: randomUUID(),
        durationMs: 2000,
        stepId,
        timeZone: "UTC",
      },
      mistakeId: entry?.mistakeId ?? "",
    });

    // The app did one of them for the learner, so it comes back another day.
    await expect(
      db.query.mistakes.findFirst({ where: { userId: user.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "open" });
  });

  it.each(["never sent", "lost reply"])(
    "keeps a guest miss once after signup (%s)",
    async (delivery) => {
      const [{ lesson, run, steps, user }, account, other] = await Promise.all([
        setupRun({ guest: true }),
        userFixture(),
        userFixture(),
      ]);

      const input = {
        answer: { kind: "check", optionId: "size" } as const,
        attemptId: randomUUID(),
        runId: run.id,
        stepId: stepOfKind(steps, "check").id,
      };

      const missed = { result: { isCorrect: false, savedMistake: true }, status: "checked" };

      const place = lessonPlace(input.stepId);

      await db
        .update(tables.learningEvents)
        .set({ place })
        .where(eq(tables.learningEvents.id, run.id));

      const first = delivery === "lost reply" ? await check(input) : null;

      expect(first?.status ?? null).toBe(delivery === "lost reply" ? "checked" : null);

      await linkGuestAccount({ account, guestUserId: user.id });
      mockSession(other.id);

      await expect(getLessonVisit({ lessonId: lesson.id })).resolves.not.toHaveProperty(
        "guestRuns",
      );

      await expect(check(input)).resolves.toStrictEqual({ status: "notFound" });

      mockSession(account.id);

      await expect(getLessonVisit({ lessonId: lesson.id })).resolves.toMatchObject({
        guestRuns: [{ guestId: user.id, runId: run.id }],
        place,
      });

      await expect(Promise.all([check(input), check(input)])).resolves.toMatchObject([
        missed,
        missed,
      ]);

      const where = { stepId: input.stepId } satisfies Filter<"attempts">;

      await expect(
        db.query.attempts.findMany({ columns: { userId: true }, where }),
      ).resolves.toStrictEqual([{ userId: account.id }]);

      await expect(
        db.query.mistakes.findMany({ columns: { userId: true }, where }),
      ).resolves.toStrictEqual([{ userId: account.id }]);
    },
  );

  it("keeps the linked queue after progress expires without reopening a finished run", async () => {
    const [{ lesson, steps, user }, account] = await Promise.all([
      setupPlayableLesson({ guest: true }),
      userFixture(),
    ]);

    const source = { lessonId: lesson.id, userId: user.id };
    const startedAt = new Date(Date.now() - 8 * MS_PER_DAY);
    const run = await lessonRunFixture({ ...source, startedAt });
    const done = await lessonRunFixture({ ...source, endedAt: new Date(), startedAt });
    const place = lessonPlace(stepOfKind(steps, "check").id);

    await db
      .update(tables.learningEvents)
      .set({ place })
      .where(eq(tables.learningEvents.id, run.id));

    await linkGuestAccount({ account, guestUserId: user.id });
    mockSession(account.id);

    const input = {
      answer: { kind: "check", optionId: "size" } as const,
      attemptId: randomUUID(),
      stepId: stepOfKind(steps, "check").id,
    };

    await expect(check({ ...input, runId: done.id })).resolves.toMatchObject({
      status: "runEnded",
    });

    const visit = await getLessonVisit({ lessonId: lesson.id });

    await expect(check({ ...input, runId: run.id })).resolves.toMatchObject({
      result: { savedMistake: true },
    });

    expect(visit.guestRuns).toStrictEqual([{ guestId: user.id, runId: run.id }]);
    expect(visit.resume).toStrictEqual([]);
    expect(visit).not.toHaveProperty("place");
  });

  it("keeps a table private until a complete submission, then restores the same marked rows", async () => {
    const { lesson, run, steps } = await setupRun({
      steps: [{ content: activityContentFixtures.fillTable, kind: "activity" }],
    });

    const send = {
      attemptId: randomUUID(),
      runId: run.id,
      stepId: stepOfKind(steps, "activity").id,
    };

    const loaded = await getPlayableLibraryLesson({ lessonId: lesson.id });

    const shown =
      loaded?.status === "ready" && loaded.lesson.steps.find((step) => step.id === send.stepId);

    expect(shown).toMatchObject({ content: { fields: { grid: expect.any(Array) } } });
    expect(JSON.stringify({ ...shown, guide: undefined })).not.toMatch(/rowOrder|chip|Cada linha/u);

    const pairs = { r1c0: "p5", r1c1: "p2", r2c0: "p1", r2c1: "p0" };
    const answer = { answer: { kind: "assignment", pairs }, kind: "activity" } as const;

    const result = {
      expected: {
        answer: { kind: "assignment", pairs: { ...pairs, r1c1: "p4" } },
        kind: "interaction",
      },
      feedback: expect.stringContaining("11 → R$ 23"),
      isCorrect: false,
    };

    await expect(
      check({ ...send, answer: { answer: { kind: "revealed" }, kind: "activity" } }),
    ).resolves.toMatchObject({ status: "invalid" });

    await expect(check({ ...send, answer })).resolves.toMatchObject({ result, status: "checked" });

    await expect(getLessonVisit({ lessonId: lesson.id })).resolves.toMatchObject({
      resume: [{ answer, result }],
    });
  });

  it("grades the rod that moved in this sitting and restores it without exposing the key", async () => {
    const { lesson, run, steps } = await setupRun({
      steps: [{ content: engineModeFixtures.scene.rods, kind: "activity" }],
    });

    const stepId = stepOfKind(steps, "activity").id;
    const { answer, content, moved } = await readRodAnswer({ lessonId: lesson.id, stepId });

    expect(JSON.stringify(content)).not.toMatch(/causes|fair|states|O vento também move o papel/u);

    const expected = {
      isCorrect: true,
      readings: { kind: "scene", outcomes: [{ correct: [moved], fair: true }] },
    };

    await expect(check({ answer, runId: run.id, stepId })).resolves.toMatchObject({
      result: expected,
      status: "checked",
    });

    await expect(getLessonVisit({ lessonId: lesson.id })).resolves.toMatchObject({
      resume: [{ answer, result: expected }],
    });
  });

  it("replays only the saved setup and restores its accepted range from the private model", async () => {
    const { lesson, run, steps } = await setupRun({
      steps: [{ content: engineModeFixtures.formulaModel.repotting, kind: "activity" }],
    });

    const send = {
      attemptId: randomUUID(),
      runId: run.id,
      stepId: stepOfKind(steps, "activity").id,
    };

    const inputs = [
      { name: "base", value: 5 },
      { name: "cover", value: 0 },
    ];

    const answer = { answer: { inputs, kind: "inputs" }, kind: "activity" } as const;
    const result = await check({ ...send, answer });

    const expected = {
      expected: null,
      isCorrect: true,
      readings: { inputs, kind: "setup", maxY: 94, minY: 74, y: 74 },
    };

    expect(result).toMatchObject({ result: expected, status: "checked" });
    await expect(check({ ...send, answer })).resolves.toStrictEqual(result);

    await expect(
      check({
        ...send,
        answer: {
          ...answer,
          answer: {
            ...answer.answer,
            inputs: [
              { name: "base", value: 2 },
              { name: "cover", value: 2 },
            ],
          },
        },
      }),
    ).resolves.toMatchObject({ status: "invalid" });

    await expect(getLessonVisit({ lessonId: lesson.id })).resolves.toMatchObject({
      resume: [{ answer, result: expected }],
    });
  });

  it("seals both predictions before revealing light and restores that submission on resume", async () => {
    const { lesson, run, steps } = await setupRun({
      steps: [{ content: activityContentFixtures.scene, kind: "activity" }],
    });

    const send = {
      attemptId: randomUUID(),
      runId: run.id,
      stepId: stepOfKind(steps, "activity").id,
    };

    const frames = ["0", "1"].map((positions, round) => ({
      marked: round ? [0, 1] : [0],
      none: false,
      positions,
      rejected: [],
      round,
    }));

    const answer = { answer: { frames, kind: "scene" }, kind: "activity" } as const;

    await expect(
      check({
        ...send,
        answer: { answer: { frames: frames.slice(1), kind: "scene" }, kind: "activity" },
      }),
    ).resolves.toMatchObject({ status: "invalid" });

    const result = await check({ ...send, answer });

    expect(result).toMatchObject({
      result: {
        isCorrect: true,
        readings: { kind: "scene", outcomes: [{ correct: [0] }, { correct: [0, 1] }] },
      },
      status: "checked",
    });

    await expect(check({ ...send, answer })).resolves.toStrictEqual(result);

    await expect(
      check({
        ...send,
        answer: {
          answer: { frames: frames.map((frame) => ({ ...frame, marked: [1] })), kind: "scene" },
          kind: "activity",
        },
      }),
    ).resolves.toMatchObject({ status: "invalid" });

    await expect(getLessonVisit({ lessonId: lesson.id })).resolves.toMatchObject({
      resume: [{ answer, result: { isCorrect: true, readings: { kind: "scene" } } }],
    });
  });

  it("records an answer sent again with its id once, and gives the same result", async () => {
    const { run, steps, user } = await setupRun();
    const stepId = stepOfKind(steps, "check").id;
    const attemptId = randomUUID();
    const answer = { kind: "check", optionId: "size" } as const;

    const first = await check({ answer, attemptId, runId: run.id, stepId });
    const again = await check({ answer, attemptId, runId: run.id, stepId });

    expect(first).toMatchObject({ result: { savedMistake: true }, status: "checked" });
    expect(again).toStrictEqual(first);

    await expect(
      db.$count(tables.attempts, matching.attempts({ stepId, userId: user.id })),
    ).resolves.toBe(1);

    await expect(db.$count(tables.mistakes, eq(tables.mistakes.userId, user.id))).resolves.toBe(1);
  });

  it("records the same answer sent twice at once a single time", async () => {
    const { run, steps, user } = await setupRun();
    const stepId = stepOfKind(steps, "check").id;
    const attemptId = randomUUID();
    const answer = { kind: "check", optionId: "size" } as const;

    const outcomes = await whileLearnerLocked({
      userId: user.id,
      waiters: 2,
      writes: () =>
        Promise.all([
          check({ answer, attemptId, runId: run.id, stepId }),
          check({ answer, attemptId, runId: run.id, stepId }),
        ]),
    });

    expect(outcomes).toStrictEqual([outcomes[0], outcomes[0]]);
    expect(outcomes[0]).toMatchObject({ result: { savedMistake: true }, status: "checked" });

    await expect(
      db.$count(tables.attempts, matching.attempts({ stepId, userId: user.id })),
    ).resolves.toBe(1);

    await expect(db.$count(tables.mistakes, eq(tables.mistakes.userId, user.id))).resolves.toBe(1);
  });

  it("records no more than a run's answers to a screen when they're sent at once", async () => {
    const { run, steps, user } = await setupRun();
    const stepId = stepOfKind(steps, "check").id;
    const answer = { kind: "check", optionId: "path" } as const;
    vi.useFakeTimers({ now: new Date(), toFake: ["Date"] });

    try {
      await whileLearnerLocked({
        userId: user.id,
        waiters: 5,
        writes: () =>
          Promise.all(
            Array.from({ length: 5 }, () =>
              check({ answer, attemptId: randomUUID(), runId: run.id, stepId }),
            ),
          ),
      });
    } finally {
      vi.useRealTimers();
    }

    await expect(
      db.$count(tables.attempts, matching.attempts({ stepId, userId: user.id })),
    ).resolves.toBe(3);
  });

  it("replays the run's last recorded answer to a copy of it sent at once", async () => {
    const { run, steps, user } = await setupRun();
    const stepId = stepOfKind(steps, "check").id;
    const answer = { kind: "check", optionId: "size" } as const;
    const attemptId = randomUUID();

    await check({ answer, attemptId: randomUUID(), runId: run.id, stepId });
    await check({ answer, attemptId: randomUUID(), runId: run.id, stepId });

    const outcomes = await whileLearnerLocked({
      userId: user.id,
      waiters: 2,
      writes: () =>
        Promise.all([
          check({ answer, attemptId, runId: run.id, stepId }),
          check({ answer, attemptId, runId: run.id, stepId }),
        ]),
    });

    expect(outcomes[1]).toStrictEqual(outcomes[0]);

    await expect(
      db.$count(tables.attempts, matching.attempts({ stepId, userId: user.id })),
    ).resolves.toBe(3);
  });

  it("keeps two learners' answers apart when they send the same id", async () => {
    const [mine, theirs] = await Promise.all([setupRun(), setupRun()]);
    const attemptId = randomUUID();
    const answer = { kind: "check", optionId: "likely" } as const;

    mockSession(mine.user.id);

    const myOutcome = await check({
      answer,
      attemptId,
      runId: mine.run.id,
      stepId: stepOfKind(mine.steps, "check").id,
    });

    mockSession(theirs.user.id);

    const theirOutcome = await check({
      answer: { kind: "check", optionId: "size" },
      attemptId,
      runId: theirs.run.id,
      stepId: stepOfKind(theirs.steps, "check").id,
    });

    expect(myOutcome).toMatchObject({ result: { isCorrect: true }, status: "checked" });
    expect(theirOutcome).toMatchObject({ result: { isCorrect: false, savedMistake: true } });

    const counts = await Promise.all(
      [mine.user.id, theirs.user.id].map((userId) =>
        db.$count(tables.attempts, eq(tables.attempts.userId, userId)),
      ),
    );

    expect(counts).toStrictEqual([1, 1]);
  });

  it("records an answer to another screen sent with an id already used here", async () => {
    const { lesson, run, user } = await setupRun({ steps: ["check", "check"] });

    const [first, second] = await db.query.steps.findMany({
      orderBy: { position: "asc" },
      where: { lessonId: lesson.id },
    });

    const attemptId = randomUUID();
    const answer = { kind: "check", optionId: "likely" } as const;

    await check({ answer, attemptId, runId: run.id, stepId: first?.id ?? "" });
    await check({ answer, attemptId, runId: run.id, stepId: second?.id ?? "" });
    await check({ answer, attemptId, runId: run.id, stepId: second?.id ?? "" });

    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, user.id))).resolves.toBe(2);
  });

  it("doesn't record an answer whose run was finished while it was graded", async () => {
    const { run, steps, user } = await setupRun();
    const stepId = stepOfKind(steps, "typedAnswer").id;

    vi.mocked(gradeTypedAnswer).mockImplementationOnce(async () => {
      await db
        .update(tables.learningEvents)
        .set({ endedAt: new Date() })
        .where(eq(tables.learningEvents.id, run.id));

      return {
        data: {
          corrections: [],
          feedback: "Both ideas are there.",
          isCorrect: true,
          keyPoints: [{ met: true, text: "We can't know the electron's exact position or path" }],
          method: "model",
          score: 1,
          spelling: null,
        },
        provenance: null,
        systemPrompt: "",
        usage: null,
        userPrompt: "",
      };
    });

    const outcome = await check({
      answer: { kind: "typedAnswer", text: "We only know where it probably is" },
      attemptId: randomUUID(),
      runId: run.id,
      stepId,
    });

    expect(outcome).toStrictEqual({ status: "runEnded" });
    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, user.id))).resolves.toBe(0);
  });

  it("doesn't record a grade the screen stopped waiting for once the answer checked after it was recorded", async () => {
    const { run, steps, user } = await setupRun();
    const stepId = stepOfKind(steps, "typedAnswer").id;
    const entered = Promise.withResolvers<null>();
    const release = Promise.withResolvers<null>();

    vi.mocked(gradeTypedAnswer).mockImplementationOnce(async () => {
      entered.resolve(null);
      await release.promise;
      return typedGrade({ feedback: "Only half of it.", isCorrect: false, score: 0.4 });
    });

    const slow = check({
      answer: { kind: "typedAnswer", text: "It's where the electron is" },
      attemptId: randomUUID(),
      runId: run.id,
      stepId,
    });

    await entered.promise;

    vi.mocked(gradeTypedAnswer).mockResolvedValueOnce(
      typedGrade({ feedback: "Both ideas are there.", isCorrect: true, score: 1 }),
    );

    await expect(
      check({
        answer: { kind: "typedAnswer", text: "We only know where it probably is" },
        attemptId: randomUUID(),
        runId: run.id,
        stepId,
      }),
    ).resolves.toMatchObject({ result: { isCorrect: true }, status: "checked" });

    release.resolve(null);

    await expect(slow).resolves.toMatchObject({
      result: { isCorrect: false, savedMistake: false },
      status: "checked",
    });

    await expect(
      db.query.attempts.findMany({
        columns: { isCorrect: true },
        where: { stepId, userId: user.id },
      }),
    ).resolves.toStrictEqual([{ isCorrect: true }]);
  });

  it("keeps an earlier answer first when its slow grade is saved before the answer checked after it", async () => {
    const { run, steps, user } = await setupRun();
    const stepId = stepOfKind(steps, "typedAnswer").id;
    const graders = [Promise.withResolvers<null>(), Promise.withResolvers<null>()] as const;
    const entered = [Promise.withResolvers<null>(), Promise.withResolvers<null>()] as const;

    vi.mocked(gradeTypedAnswer)
      .mockImplementationOnce(async () => {
        entered[0].resolve(null);
        await graders[0].promise;
        return typedGrade({ feedback: "Only half of it.", isCorrect: false, score: 0.4 });
      })
      .mockImplementationOnce(async () => {
        entered[1].resolve(null);
        await graders[1].promise;
        return typedGrade({ feedback: "Both ideas are there.", isCorrect: true, score: 1 });
      });

    const earlier = check({
      answer: { kind: "typedAnswer", text: "It's where the electron is" },
      attemptId: randomUUID(),
      runId: run.id,
      stepId,
    });

    await entered[0].promise;

    const later = check({
      answer: { kind: "typedAnswer", text: "We only know where it probably is" },
      attemptId: randomUUID(),
      runId: run.id,
      stepId,
    });

    await entered[1].promise;

    graders[0].resolve(null);

    await expect(earlier).resolves.toMatchObject({ result: { isCorrect: false } });

    graders[1].resolve(null);

    await expect(later).resolves.toMatchObject({ result: { isCorrect: true } });

    await expect(
      db.query.attempts.findMany({
        columns: { isCorrect: true },
        orderBy: { answeredAt: "asc" },
        where: { stepId, userId: user.id },
      }),
    ).resolves.toStrictEqual([{ isCorrect: false }, { isCorrect: true }]);
  });

  it("records an answer given just before midnight and saved after another screen's answer on its skill", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-01T23:59:50Z"));

    try {
      const { lesson, run, skill, user } = await setupRun({
        steps: ["typedAnswer", "typedAnswer"],
      });

      const [first, second] = await db.query.steps.findMany({
        orderBy: { position: "asc" },
        where: { lessonId: lesson.id },
      });

      const entered = Promise.withResolvers<null>();
      const release = Promise.withResolvers<null>();

      vi.mocked(gradeTypedAnswer)
        .mockImplementationOnce(async () => {
          entered.resolve(null);
          await release.promise;
          return typedGrade({ feedback: "Only half of it.", isCorrect: false, score: 0.4 });
        })
        .mockResolvedValueOnce(
          typedGrade({ feedback: "Both ideas are there.", isCorrect: true, score: 1 }),
        );

      const beforeMidnight = check({
        answer: { kind: "typedAnswer", text: "It's where the electron is" },
        runId: run.id,
        stepId: first?.id ?? "",
      });

      await entered.promise;

      vi.setSystemTime(new Date("2026-09-02T00:00:05Z"));

      await expect(
        check({
          answer: { kind: "typedAnswer", text: "We only know where it probably is" },
          runId: run.id,
          stepId: second?.id ?? "",
        }),
      ).resolves.toMatchObject({ result: { isCorrect: true }, status: "checked" });

      release.resolve(null);

      await expect(beforeMidnight).resolves.toMatchObject({
        result: { isCorrect: false },
        status: "checked",
      });

      await expect(
        db.query.attempts.findMany({
          columns: { answeredAt: true, localDate: true },
          orderBy: { answeredAt: "asc" },
          where: { userId: user.id },
        }),
      ).resolves.toStrictEqual([
        { answeredAt: new Date("2026-09-01T23:59:50Z"), localDate: new Date("2026-09-01") },
        { answeredAt: new Date("2026-09-02T00:00:05Z"), localDate: new Date("2026-09-02") },
      ]);

      await expect(
        db.query.learnerSkills
          .findFirst({
            columns: { lastReviewedAt: true },
            where: { skillId: skill.id, userId: user.id },
          })
          .then(foundRow),
      ).resolves.toStrictEqual({ lastReviewedAt: new Date("2026-09-02T00:00:05Z") });
    } finally {
      vi.useRealTimers();
    }
  });

  it("saves a language answer with its evidence or neither, so one sent again saves both", async () => {
    const [user, { lesson, steps, word }] = await Promise.all([
      userFixture(),
      languageLessonFixture(),
    ]);

    const run = await lessonRunFixture({ lessonId: lesson.id, userId: user.id });
    mockSession(user.id);

    const sent = {
      answer: { kind: "translation", selectedOptionId: word.id },
      attemptId: randomUUID(),
      runId: run.id,
      stepId: stepOfKind(steps, "translation").id,
    } as const;

    vi.mocked(applyLevelEvidence).mockImplementationOnce(() => {
      throw new Error("Connection terminated unexpectedly");
    });

    await expect(check(sent)).rejects.toThrow("Connection terminated unexpectedly");
    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, user.id))).resolves.toBe(0);

    await expect(check(sent)).resolves.toMatchObject({
      result: { isCorrect: true },
      status: "checked",
    });

    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, user.id))).resolves.toBe(1);

    await expect(
      db.query.languageSkillLevels.findMany({
        columns: { windowCorrect: true, windowTotal: true },
        where: { userId: user.id },
      }),
    ).resolves.toStrictEqual([{ windowCorrect: 1, windowTotal: 1 }]);

    await expect(
      db.$count(tables.learnerWords, matching.learnerWords({ userId: user.id, wordId: word.id })),
    ).resolves.toBe(1);
  });

  it("gives a written answer the model graded its saved verdict when it's sent again", async () => {
    const { run, steps, user } = await setupRun();
    const stepId = stepOfKind(steps, "typedAnswer").id;
    const attemptId = randomUUID();
    const answer = { kind: "typedAnswer", text: "We only know where it probably is" } as const;

    vi.mocked(gradeTypedAnswer).mockResolvedValueOnce({
      data: {
        corrections: [],
        feedback: "Both ideas are there.",
        isCorrect: true,
        keyPoints: [
          { met: true, text: "We can't know the electron's exact position or path" },
          { met: true, text: "The cloud shows where it's likely to be found" },
        ],
        method: "model",
        score: 1,
        spelling: null,
      },
      provenance: null,
      systemPrompt: "",
      usage: null,
      userPrompt: "",
    });

    const first = await check({ answer, attemptId, runId: run.id, stepId });
    const again = await check({ answer, attemptId, runId: run.id, stepId });

    expect(first).toMatchObject({ result: { checked: true, isCorrect: true, score: 1 } });
    expect(again).toMatchObject({ result: { checked: true, isCorrect: true, score: 1 } });
    expect(gradeTypedAnswer).toHaveBeenCalledOnce();

    await expect(
      db.$count(tables.attempts, matching.attempts({ stepId, userId: user.id })),
    ).resolves.toBe(1);
  });

  it("saves a miss on a screen without its own skill under the lesson's first skill, so the notebook lists it", async () => {
    const { lesson, run, skill, steps, user } = await setupRun();
    const other = await skillFixture();
    await lessonSkillFixture({ lessonId: lesson.id, skillId: other.id });
    const step = stepOfKind(steps, "check");

    await check({ answer: { kind: "check", optionId: "size" }, runId: run.id, stepId: step.id });

    const [mistake, attempt] = await Promise.all([
      db.query.mistakes.findFirst({ where: { userId: user.id } }).then(foundRow),
      db.query.attempts.findFirst({ where: { stepId: step.id, userId: user.id } }).then(foundRow),
    ]);

    expect(mistake).toMatchObject({ skillId: skill.id, status: "open", stepId: step.id });
    expect(attempt.skillId).toBe(skill.id);
  });

  it("records nothing when the grader fails, so a grading failure is never a mistake", async () => {
    const { run, steps, user } = await setupRun();
    const step = stepOfKind(steps, "typedAnswer");

    vi.mocked(gradeTypedAnswer).mockRejectedValueOnce(
      new Error("AI provider didn't grade every key point of a typed answer"),
    );

    await expect(
      check({
        answer: { kind: "typedAnswer", text: "Because it's probably around there" },
        runId: run.id,
        stepId: step.id,
      }),
    ).rejects.toThrow("grade every key point");

    const [attempts, mistakes] = await Promise.all([
      db.$count(tables.attempts, matching.attempts({ stepId: step.id, userId: user.id })),
      db.$count(tables.mistakes, matching.mistakes({ stepId: step.id, userId: user.id })),
    ]);

    expect([attempts, mistakes]).toStrictEqual([0, 0]);
  });

  it.each([
    {
      arrangedWords: ["The", "bus", "arrived", "yesterday."],
      correctAnswer: "Yesterday the bus arrived.",
    },
  ])("grades stored reading orders: $arrangedWords", async ({ arrangedWords, correctAnswer }) => {
    const { run, steps, user } = await setupSentenceOrderRun();
    const stepId = stepOfKind(steps, "reading").id;

    const outcome = await check({
      answer: { arrangedWords, kind: "reading" },
      runId: run.id,
      stepId,
    });

    expect(outcome).toMatchObject({
      result: { correctAnswer, isCorrect: true, savedMistake: false },
      status: "checked",
    });

    await expect(
      db.$count(tables.mistakes, matching.mistakes({ stepId, userId: user.id })),
    ).resolves.toBe(0);

    await expect(
      db.query.attempts.findFirst({ where: { stepId, userId: user.id } }).then(foundRow),
    ).resolves.toMatchObject({ isCorrect: true });

    await expect(
      db.query.languageSkillLevels.findMany({
        columns: { windowCorrect: true, windowTotal: true },
        where: { userId: user.id },
      }),
    ).resolves.toStrictEqual([{ windowCorrect: 1, windowTotal: 1 }]);
  });

  it.each(["spokenAnswer"])("accepts a stored translation order on %s", async (kind) => {
    const { run, steps, user } = await setupSentenceOrderRun();
    const stepId = stepOfKind(steps, kind).id;

    const outcome = await check({
      answer: { arrangedWords: ["O", "ônibus", "chegou", "ontem."], kind: "listening" },
      runId: run.id,
      stepId,
    });

    expect(outcome).toMatchObject({
      result: { correctAnswer: "Ontem o ônibus chegou.", isCorrect: true, savedMistake: false },
      status: "checked",
    });

    await expect(
      db.$count(tables.mistakes, matching.mistakes({ stepId, userId: user.id })),
    ).resolves.toBe(0);
  });

  it("grades a spoken screen played as listening, and saves a miss as a listening mistake", async () => {
    const [user, { lesson, steps }] = await Promise.all([userFixture(), languageLessonFixture()]);
    const run = await lessonRunFixture({ lessonId: lesson.id, userId: user.id });
    const stepId = stepOfKind(steps, "spokenAnswer").id;
    mockSession(user.id);

    const wrong = await check({
      answer: { arrangedWords: ["o", "Quanto", "é", "aluguel?"], kind: "listening" },
      runId: run.id,
      stepId,
    });

    await expect(getLessonVisit({ lessonId: lesson.id })).resolves.toMatchObject({
      resume: [
        {
          answer: { arrangedWords: ["o", "Quanto", "é", "aluguel?"], kind: "listening" },
          isCorrect: false,
          result: { checked: true, correctAnswer: "Quanto é o aluguel?" },
          stepId,
        },
      ],
    });

    await expect(getMistakePractice({ includeAllFormats: true })).resolves.toMatchObject({
      practice: [
        {
          lesson: {
            step: {
              id: stepId,
              listening: {
                wordBankOptions: expect.arrayContaining([
                  expect.objectContaining({ tileWord: "quanto", word: "Quanto" }),
                  expect.objectContaining({ tileWord: "aluguel", word: "aluguel?" }),
                ]),
              },
            },
          },
        },
      ],
    });

    const right = await check({
      answer: { arrangedWords: ["Quanto", "é", "o", "aluguel?"], kind: "listening" },
      runId: run.id,
      stepId,
    });

    expect(right).toMatchObject({ result: { isCorrect: true }, status: "checked" });

    expect(wrong).toMatchObject({
      result: { correctAnswer: "Quanto é o aluguel?", isCorrect: false, savedMistake: true },
      status: "checked",
    });

    const mistake = foundRow(
      await db.query.mistakes.findFirst({ where: { stepId, userId: user.id } }),
    );

    expect(mistake.snapshot).toMatchObject({ answer: "o Quanto é aluguel?", format: "listening" });

    await expect(
      answerMistakePractice({
        input: {
          answer: { dontKnow: true },
          attemptId: randomUUID(),
          durationMs: 2000,
          stepId,
          timeZone: "UTC",
        },
        mistakeId: mistake.id,
      }),
    ).resolves.toMatchObject({
      feedback: { isCorrect: false, lessonResult: { correctAnswer: "Quanto é o aluguel?" } },
      status: "ready",
    });
  });

  it("counts a spoken screen answered by typing as writing, not speaking", async () => {
    const [user, { lesson, steps }] = await Promise.all([userFixture(), languageLessonFixture()]);
    const run = await lessonRunFixture({ lessonId: lesson.id, userId: user.id });
    mockSession(user.id);

    await expect(
      check({
        answer: { kind: "spokenAnswer", text: "Quanto é o aluguel?" },
        runId: run.id,
        stepId: stepOfKind(steps, "spokenAnswer").id,
      }),
    ).resolves.toMatchObject({ status: "checked" });

    await expect(
      db.query.languageSkillLevels.findMany({
        columns: { skill: true },
        where: { userId: user.id },
      }),
    ).resolves.toStrictEqual([{ skill: "writing" }]);
  });

  it.each([
    {
      answer: { arrangedWords: ["much", "How", "is", "the", "rent?"], kind: "reading" },
      snapshot: { correctAnswer: "How much is the rent?", question: "Quanto é o aluguel?" },
    },
    {
      answer: { arrangedWords: ["o", "Quanto", "é", "aluguel?"], kind: "listening" },
      snapshot: { correctAnswer: "Quanto é o aluguel?", question: "How much is the rent?" },
    },
    {
      answer: { kind: "translation", selectedOptionId: randomUUID() },
      snapshot: { correctAnswer: "rent", question: "aluguel" },
    },
  ] satisfies { answer: LessonStepAnswer; snapshot: object }[])(
    "saves a $answer.kind miss with the prompt the learner saw",
    async ({ answer, snapshot }) => {
      const [user, { lesson, steps }] = await Promise.all([userFixture(), languageLessonFixture()]);
      const run = await lessonRunFixture({ lessonId: lesson.id, userId: user.id });
      const stepId = stepOfKind(steps, answer.kind).id;
      mockSession(user.id);

      await expect(check({ answer, runId: run.id, stepId })).resolves.toMatchObject({
        result: { isCorrect: false, savedMistake: true },
        status: "checked",
      });

      await expect(
        db.query.mistakes.findFirst({ where: { stepId, userId: user.id } }).then(foundRow),
      ).resolves.toMatchObject({ snapshot: { ...snapshot, format: answer.kind } });
    },
  );

  it("refuses answers to reading screens and answers that don't fit the screen", async () => {
    const { run, steps, user } = await setupRun();

    const [hook, mismatch] = await Promise.all([
      check({
        answer: { kind: "check", optionId: "no" },
        runId: run.id,
        stepId: stepOfKind(steps, "hook").id,
      }),
      check({
        answer: { kind: "check", optionId: "missing" },
        runId: run.id,
        stepId: stepOfKind(steps, "check").id,
      }),
    ]);

    expect([hook, mismatch]).toStrictEqual([{ status: "invalid" }, { status: "invalid" }]);
    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, user.id))).resolves.toBe(0);
  });

  it("only counts answers toward the learner's own open run of that lesson", async () => {
    const { lesson, run, steps, user } = await setupRun();
    const other = await setupRun();
    const stepId = stepOfKind(steps, "check").id;
    const answer = { kind: "check", optionId: "likely" } as const;

    mockSession(user.id);

    const [otherLessonRun, finishedRun] = await Promise.all([
      check({ answer, runId: other.run.id, stepId }),
      lessonRunFixture({ endedAt: new Date(), lessonId: lesson.id, userId: user.id }).then(
        (ended) => check({ answer, runId: ended.id, stepId }),
      ),
    ]);

    expect(otherLessonRun).toStrictEqual({ status: "notFound" });
    expect(finishedRun).toStrictEqual({ status: "runEnded" });

    const stranger = await userFixture();
    mockSession(stranger.id);

    await expect(check({ answer, runId: run.id, stepId })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it.each([{ guest: false, tier: "free" as const }])(
    "grades a $tier learner's written answer with the model past their small AI help, without counting it",
    async ({ guest, tier }) => {
      const { run, steps, user } = await setupRun({ guest });
      const capped = getUsageRule({ kind: "assist", tier }).day ?? 0;

      await usageRecordsFixture({
        count: capped,
        createdAt: new Date(),
        kind: "assist",
        userId: user.id,
      });

      vi.mocked(gradeTypedAnswer).mockResolvedValueOnce({
        data: {
          corrections: [],
          feedback: "Both ideas are there.",
          isCorrect: true,
          keyPoints: [
            { met: true, text: "We can't know the electron's exact position or path" },
            { met: true, text: "The cloud shows where it's likely to be found" },
          ],
          method: "model",
          score: 1,
          spelling: null,
        },
        provenance: null,
        systemPrompt: "",
        usage: null,
        userPrompt: "",
      });

      const outcome = await check({
        answer: {
          kind: "typedAnswer",
          text: "We can't pin down its path, so the cloud maps where it's probably found",
        },
        runId: run.id,
        stepId: stepOfKind(steps, "typedAnswer").id,
      });

      expect(outcome).toMatchObject({
        result: { checked: true, isCorrect: true, savedMistake: false, score: 1 },
        status: "checked",
      });

      expect(gradeTypedAnswer).toHaveBeenCalledOnce();

      await expect(
        db.$count(tables.usageRecords, matching.usageRecords({ kind: "assist", userId: user.id })),
      ).resolves.toBe(capped);
    },
  );

  it("past a few graded answers to a screen today, still takes an accepted answer and shows the rest as not checked", async () => {
    const { run, steps, user } = await setupRun();
    const stepId = stepOfKind(steps, "typedAnswer").id;

    await db
      .insert(tables.modelGrades)
      .values(Array.from({ length: 5 }, () => ({ questionId: stepId, userId: user.id })));

    const paraphrase = await check({
      answer: { kind: "typedAnswer", text: "Because it's probably around there" },
      runId: run.id,
      stepId,
    });

    const accepted = await check({
      answer: { kind: "typedAnswer", text: "it shows where the electron is likely to be." },
      runId: run.id,
      stepId,
    });

    expect(paraphrase).toMatchObject({
      result: {
        checked: false,
        correctAnswer:
          "Because we can't pin down where the electron is. The cloud maps where it's most likely to be.",
        feedback: null,
        keyPoints: null,
        savedMistake: false,
        score: null,
      },
      status: "checked",
    });

    expect(accepted).toMatchObject({ result: { checked: true, isCorrect: true, score: 1 } });
    expect(gradeTypedAnswer).not.toHaveBeenCalled();

    const [attempts, mistakes] = await Promise.all([
      db.$count(
        tables.attempts,
        matching.attempts({ answeredAt: { gte: run.startedAt }, stepId, userId: user.id }),
      ),
      db.$count(tables.mistakes, matching.mistakes({ stepId, userId: user.id })),
    ]);

    expect([attempts, mistakes]).toStrictEqual([1, 0]);
  });

  it("grades written answers sent at once with the model no more than a screen's daily cap", async () => {
    const { run, steps } = await setupRun();
    const stepId = stepOfKind(steps, "typedAnswer").id;
    const sent = 8;

    Array.from({ length: sent }).forEach(() => {
      vi.mocked(gradeTypedAnswer).mockResolvedValueOnce(
        typedGrade({ feedback: "Close.", isCorrect: false, score: 0.5 }),
      );
    });

    const outcomes = await Promise.all(
      Array.from({ length: sent }, () =>
        check({
          answer: { kind: "typedAnswer", text: "Because it's probably around there" },
          attemptId: randomUUID(),
          runId: run.id,
          stepId,
        }),
      ),
    );

    expect(outcomes.every((outcome) => outcome.status === "checked")).toBe(true);
    expect(gradeTypedAnswer).toHaveBeenCalledTimes(5);
  });

  it("grades a guest's written answer by code once the AI budget all guests share is spent", async () => {
    const { run, steps, user } = await setupRun({ guest: true });
    vi.useFakeTimers({ toFake: ["Date"] });

    vi.mocked(gradeTypedAnswer).mockResolvedValueOnce(
      typedGrade({ feedback: "Close.", isCorrect: false, score: 0.5 }),
    );

    try {
      await useIsolatedBudgetDay();

      await db
        .insert(tables.guestSpendDays)
        .values({
          day: getUsagePeriodStarts(new Date()).day,
          spentMicros: GUEST_DAILY_SPEND_BUDGET_MICROS,
        });

      const outcome = await check({
        answer: { kind: "typedAnswer", text: "Because it's probably around there" },
        runId: run.id,
        stepId: stepOfKind(steps, "typedAnswer").id,
      });

      expect(outcome).toMatchObject({ result: { checked: false }, status: "checked" });
      expect(gradeTypedAnswer).not.toHaveBeenCalled();

      await expect(
        db.$count(tables.modelGrades, eq(tables.modelGrades.userId, user.id)),
      ).resolves.toBe(0);
    } finally {
      vi.useRealTimers();
      vi.mocked(gradeTypedAnswer).mockReset();
    }
  });

  it("needs a session and a real step", async () => {
    mockSession(null);

    await expect(
      check({
        answer: { kind: "check", optionId: "a" },
        runId: randomUUID(),
        stepId: randomUUID(),
      }),
    ).resolves.toStrictEqual({ status: "unauthorized" });

    const learner = await userFixture();
    mockSession(learner.id);

    await expect(
      check({ answer: { kind: "check", optionId: "a" }, runId: randomUUID(), stepId: "nope" }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});

function writingNote(data: Awaited<ReturnType<typeof giveWritingFeedback>>["data"]) {
  return {
    data,
    provenance: {
      ...generatedProvenance(),
      latencyMs: 1,
      provider: "test",
      requestedModel: "test",
      usage: {},
    },
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  };
}

describe("short writing feedback", () => {
  const content = activityContentFixtures.shortWriting;
  const steps = [{ content, kind: "activity" as const }];

  it("keeps one assist and its feedback through a failed save, retry and reopen", async () => {
    const taught = "A request should name the file.";

    const setup = await setupRun({
      steps: [
        { content: { text: taught }, kind: "explanation" },
        ...steps,
        { content: { text: "Later." }, kind: "explanation" },
      ],
    });

    const stepId = stepOfKind(setup.steps, "activity").id;
    const runId = setup.run.id;
    const input = { attemptId: randomUUID(), runId, stepId };

    const invalid = ["  ", "...", "Anyone free?!", content.fields.situation];

    await Promise.all(
      invalid.map((text) =>
        expect(check({ ...input, answer: writtenMessage(text) })).resolves.toStrictEqual({
          status: "invalid",
        }),
      ),
    );

    expect(giveWritingFeedback).not.toHaveBeenCalled();

    const feedback = {
      explanation: "Name the price list so Sam knows which file to send.",
      kind: "revision" as const,
      quote: "can you help",
    };

    const entered = Promise.withResolvers<null>();
    const release = Promise.withResolvers<null>();

    vi.mocked(giveWritingFeedback).mockImplementationOnce(async () => {
      entered.resolve(null);
      await release.promise;
      return writingNote(feedback);
    });

    const message = "Sam, can you help?";
    const send = () => check({ ...input, answer: writtenMessage(message) });

    const result = {
      checked: false,
      keyPoints: null,
      readings: { feedback, kind: "shortWriting", parts: [{ id: "message", text: message }] },
      savedMistake: false,
      score: null,
    };

    vi.mocked(savePracticeAnswer).mockRejectedValueOnce(new Error("The save failed"));
    const first = send();
    await entered.promise;
    const duplicate = await send();
    release.resolve(null);

    await expect(first).rejects.toThrow("The save failed");
    expect(duplicate).toStrictEqual({ status: "retryable" });

    await expect(send()).resolves.toMatchObject({ result, status: "checked" });

    await expect(
      startLibraryLesson({ input: { runId, timeZone: "UTC" }, lessonId: setup.lesson.id }),
    ).resolves.toMatchObject({ run: { answers: [{ result }] } });

    expect(giveWritingFeedback).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        lesson: [taught, content.check.explanation],
        parts: [expect.objectContaining({ text: message })],
      }),
    );

    const userId = setup.user.id;

    await expect(
      db.$count(
        tables.usageRecords,
        matching.usageRecords({ kind: "assist", releasedAt: { isNull: true }, userId }),
      ),
    ).resolves.toBe(1);

    await expect(db.$count(tables.attempts, matching.attempts({ stepId, userId }))).resolves.toBe(
      0,
    );

    const revised = "Sam, can you send me the price list today?";

    const revision = {
      explanation: "The verb and file name make the task clear.",
      kind: "strength" as const,
      quote: "send me the price list",
    };

    vi.mocked(giveWritingFeedback).mockResolvedValueOnce(writingNote(revision));

    const retry = {
      answer: writtenMessage(revised),
      attemptId: randomUUID(),
      durationMs: 0,
      retryRound: 0,
      runId,
      timeZone: "UTC",
    };

    const revisedResult = {
      ...result,
      readings: {
        ...result.readings,
        feedback: revision,
        parts: [{ id: "message", text: revised }],
      },
    };

    vi.mocked(savePracticeAnswer).mockRejectedValueOnce(new Error("The revision failed"));

    await expect(checkLessonStep({ input: retry, stepId })).rejects.toThrow("The revision failed");

    await expect(checkLessonStep({ input: retry, stepId })).resolves.toMatchObject({
      result: revisedResult,
      status: "checked",
    });

    await expect(
      startLibraryLesson({ input: { runId, timeZone: "UTC" }, lessonId: setup.lesson.id }),
    ).resolves.toMatchObject({ run: { answers: [{ result: revisedResult }] } });

    expect(giveWritingFeedback).toHaveBeenCalledTimes(2);

    await expect(
      db.$count(
        tables.usageRecords,
        matching.usageRecords({ kind: "assist", releasedAt: { isNull: true }, userId }),
      ),
    ).resolves.toBe(2);
  });

  it.each(["limit", "failure", "unverified quote"])(
    "completes without a verdict or charged assist on %s",
    async (reason) => {
      const setup = await setupRun({ guest: true, steps });
      const userId = setup.user.id;
      const stepId = stepOfKind(setup.steps, "activity").id;

      const count =
        reason === "limit" ? (getUsageRule({ kind: "assist", tier: "guest" }).day ?? 0) : 0;

      if (count) {
        await usageRecordsFixture({ count, createdAt: new Date(), kind: "assist", userId });
      } else if (reason === "unverified quote") {
        vi.mocked(giveWritingFeedback).mockResolvedValueOnce(writingNote(null));
      } else {
        vi.mocked(giveWritingFeedback).mockRejectedValueOnce(new Error("Unavailable"));
      }

      const runId = setup.run.id;

      const response = await check({
        answer: writtenMessage("Could I get the prices today?"),
        attemptId: randomUUID(),
        runId,
        stepId,
      });

      expect(response).toMatchObject({
        result: { checked: false, feedback: content.check.explanation, score: null },
        status: "checked",
      });

      expect(giveWritingFeedback).toHaveBeenCalledTimes(count ? 0 : 1);

      await expect(
        db.$count(
          tables.usageRecords,
          matching.usageRecords({ kind: "assist", releasedAt: { isNull: true }, userId }),
        ),
      ).resolves.toBe(count);

      await expect(
        startLibraryLesson({ input: { runId, timeZone: "UTC" }, lessonId: setup.lesson.id }),
      ).resolves.toMatchObject({ run: { answers: [{ stepId }] } });
    },
  );

  it("keeps the assist claimed when the feedback is still being written", async () => {
    const setup = await setupRun({ guest: true, steps });
    const userId = setup.user.id;
    vi.mocked(settleWithin).mockResolvedValueOnce({ status: "timedOut" });

    const response = await check({
      answer: writtenMessage("Could I get the prices today?"),
      attemptId: randomUUID(),
      runId: setup.run.id,
      stepId: stepOfKind(setup.steps, "activity").id,
    });

    expect(response).toMatchObject({
      result: { checked: false, feedback: content.check.explanation, score: null },
      status: "checked",
    });

    await expect(
      db.$count(
        tables.usageRecords,
        matching.usageRecords({ kind: "assist", releasedAt: { isNull: true }, userId }),
      ),
    ).resolves.toBe(1);
  });
});

function writtenMessage(message: string): LessonStepAnswer {
  return { answer: { kind: "assignment", pairs: { message } }, kind: "activity" };
}

async function setupSpeech(guest = false) {
  const setup = await setupRun({
    guest,
    steps: [{ content: activityContentFixtures.speak, kind: "activity" }],
  });

  const stepId = stepOfKind(setup.steps, "activity").id;
  const runId = setup.run.id;

  const send = (practiceAction: "record" | "defer" | "prepare", attemptId = randomUUID()) =>
    checkLessonStep({
      input: {
        answer: { answer: { kind: "assignment", pairs: {} }, kind: "activity" },
        attemptId,
        durationMs: 1000,
        practiceAction,
        runId,
        timeZone: "UTC",
        ...(practiceAction === "record" && {
          recording: Buffer.from(ONE_SECOND_RECORDING).toString("base64"),
        }),
      },
      stepId,
    });

  return { lessonId: setup.lesson.id, runId, send, stepId, userId: setup.user.id };
}

describe("a sketch practice", () => {
  it.each(["timeout", "error", "malformed", "exhausted"])(
    "completes and restores a drawing without charging for missing feedback (%s)",
    async (reason) => {
      const { lesson, steps, user, run } = await setupRun({
        guest: true,
        steps: [{ content: activityContentFixtures.sketch, kind: "activity" }],
      });

      const stepId = stepOfKind(steps, "activity").id;
      const userId = user.id;

      const count =
        reason === "exhausted" ? (getUsageRule({ kind: "assist", tier: "guest" }).day ?? 1) : 0;

      if (count) {
        await usageRecordsFixture({ count, createdAt: new Date(), kind: "assist", userId });
      }

      const input = { attemptId: randomUUID(), durationMs: 1000, runId: run.id, timeZone: "UTC" };

      await expect(
        checkLessonStep({
          input: {
            ...input,
            answer: { answer: { kind: "assignment", pairs: {} }, kind: "activity" },
            attemptId: randomUUID(),
            practiceAction: "prepare",
          },
          stepId,
        }),
      ).resolves.toMatchObject({ result: { practiceStatus: "ready" } });

      if (reason === "timeout") {
        vi.mocked(settleWithin).mockResolvedValueOnce({ status: "timedOut" });
      } else if (reason === "error") {
        vi.mocked(inspectSketch).mockRejectedValueOnce(new Error("provider unavailable"));
      } else if (reason === "malformed") {
        vi.mocked(inspectSketch).mockResolvedValueOnce({
          ...writingNote(null),
          data: { present: [], subject: "drawing" },
        });
      }

      const drawing = {
        kind: "sketch" as const,
        strokes: [
          [
            { x: 0, y: 0 },
            { x: 1, y: 1 },
          ],
        ],
      };

      const submit = () =>
        checkLessonStep({
          input: { ...input, answer: { answer: drawing, kind: "activity" } },
          stepId,
        });

      const result = {
        checked: false,
        feedback: activityContentFixtures.sketch.check.explanation,
        readings: drawing,
      };

      const response = await submit();

      expect(response).toMatchObject({ result });
      expect(response).not.toHaveProperty("result.readings.assessment");
      await expect(submit()).resolves.toMatchObject({ result });

      await expect(
        startLibraryLesson({ input: { runId: run.id, timeZone: "UTC" }, lessonId: lesson.id }),
      ).resolves.toMatchObject({ run: { answers: [{ result }] } });

      await expect(
        db.$count(
          tables.usageRecords,
          matching.usageRecords({ kind: "assist", releasedAt: { isNull: true }, userId }),
        ),
      ).resolves.toBe(count);

      expect(inspectSketch).toHaveBeenCalledTimes(reason === "timeout" || count ? 0 : 1);
    },
  );

  it.each([true, false])(
    "restores a valid private photo at the material limit (assessed %s)",
    async (assessed) => {
      const { lesson, run, steps, user } = await setupRun({
        steps: [{ content: activityContentFixtures.sketch, kind: "activity" }],
      });

      const stepId = stepOfKind(steps, "activity").id;
      const attemptId = randomUUID();

      await usageRecordsFixture({ count: 3, kind: "upload", userId: user.id });

      const send = (id: string) =>
        check({
          answer: {
            answer: { kind: "sketchPhoto", pathname: `sources/${id}/sketch-${attemptId}.jpg` },
            kind: "activity",
          },
          attemptId,
          runId: run.id,
          stepId,
        });

      await expect(send(randomUUID())).resolves.toMatchObject({ status: "invalid" });
      expect(readUploadedBlob).not.toHaveBeenCalled();

      const blob = { contentType: "image/jpeg", url: "private" };
      vi.mocked(readUploadedBlob).mockResolvedValueOnce({ ...blob, bytes: new Uint8Array([1, 2]) });

      await expect(send(user.id)).resolves.toMatchObject({ status: "invalid" });
      expect(inspectSketch).not.toHaveBeenCalled();

      const bytes = await sharp({
        create: { background: "white", channels: 3, height: 600, width: 720 },
      })
        .jpeg()
        .toBuffer();

      const oversized = new Uint8Array(2 * 1024 * 1024 + 1);
      oversized.set(bytes);
      vi.mocked(readUploadedBlob).mockResolvedValueOnce({ ...blob, bytes: oversized });

      await expect(send(user.id)).resolves.toMatchObject({ status: "invalid" });
      expect(inspectSketch).not.toHaveBeenCalled();

      vi.mocked(readUploadedBlob).mockResolvedValueOnce({ ...blob, bytes });

      vi.mocked(inspectSketch).mockResolvedValueOnce({
        ...writingNote(null),
        data: { present: assessed ? [true, true, false] : [], subject: "drawing" },
      });

      const fields = activityContentFixtures.sketch.fields;

      const result = {
        readings: {
          ...(assessed && {
            assessment: {
              points: [fields.criteria[0]?.strength, fields.criteria[2]?.revision],
              right: false,
            },
          }),
          kind: "sketch",
          thumbnail: expect.stringMatching(/^\/9j/u),
        },
      };

      vi.mocked(savePracticeAnswer).mockRejectedValueOnce(new Error("save interrupted"));

      await expect(send(user.id)).rejects.toThrow("save interrupted");
      await expect(send(user.id)).resolves.toMatchObject({ result });

      await expect(
        startLibraryLesson({ input: { runId: run.id, timeZone: "UTC" }, lessonId: lesson.id }),
      ).resolves.toMatchObject({ run: { answers: [{ result }] } });

      expect(inspectSketch).toHaveBeenCalledOnce();
      expect(readUploadedBlob).toHaveBeenCalledTimes(3);

      await expect(
        db.$count(
          tables.usageRecords,
          matching.usageRecords({ kind: "assist", releasedAt: { isNull: true }, userId: user.id }),
        ),
      ).resolves.toBe(assessed ? 1 : 0);

      await expect(
        db.$count(tables.usageRecords, matching.usageRecords({ kind: "upload", userId: user.id })),
      ).resolves.toBe(3);
    },
  );

  it("accepts a deferred sketch once, unscored, without joining separate strokes", async () => {
    const { lesson, run, steps } = await setupRun({
      steps: [{ content: activityContentFixtures.sketch, kind: "activity" }],
    });

    const stepId = stepOfKind(steps, "activity").id;
    const runId = run.id;
    const lessonId = lesson.id;
    const input = { attemptId: randomUUID(), durationMs: 1000, runId, timeZone: "UTC" };

    await expect(
      checkLessonStep({
        input: {
          ...input,
          answer: { answer: { kind: "assignment", pairs: {} }, kind: "activity" },
          practiceAction: "defer",
        },
        stepId,
      }),
    ).resolves.toMatchObject({ result: { practiceStatus: "deferred" } });

    await expect(
      completeLibraryLesson({ input: { runId, timeZone: "UTC" }, lessonId }),
    ).resolves.toMatchObject({ status: "completed" });

    await expect(getPlayableLibraryLesson({ lessonId })).resolves.toMatchObject({
      lesson: { deferredPractice: { runId, stepId } },
    });

    const sketch = {
      kind: "sketch" as const,
      strokes: [
        [
          { x: 0, y: 0 },
          { x: 0.1, y: 0 },
        ],
        [
          { x: 1, y: 1 },
          { x: 0.9, y: 1 },
        ],
      ],
    };

    const attemptId = randomUUID();

    const send = () =>
      checkLessonStep({
        input: { ...input, answer: { answer: sketch, kind: "activity" }, attemptId },
        stepId,
      });

    await expect(send()).resolves.toMatchObject({ status: "invalid" });

    sketch.strokes.push([
      { x: 0, y: 0 },
      { x: 0.6, y: 0 },
    ]);

    vi.mocked(inspectSketch).mockResolvedValueOnce({
      ...writingNote(null),
      data: { present: [true, true, true], subject: "drawing" },
    });

    await expect(send()).resolves.toMatchObject({
      result: { checked: false, readings: { ...sketch, assessment: { right: true } } },
    });

    const original = structuredClone(sketch);
    sketch.strokes.pop();

    await expect(send()).resolves.toMatchObject({ result: { checked: false, readings: original } });

    expect(inspectSketch).toHaveBeenCalledOnce();

    // The response was lost. The learner edits without first seeing Try again.
    const edited = { ...original, strokes: original.strokes.slice(-1) };

    const edit = {
      ...input,
      answer: { answer: edited, kind: "activity" as const },
      attemptId: randomUUID(),
    };

    vi.mocked(inspectSketch).mockRejectedValueOnce(new Error("unavailable"));
    const changed = { result: { readings: edited } };

    await expect(checkLessonStep({ input: edit, stepId })).resolves.toMatchObject(changed);
    await expect(checkLessonStep({ input: edit, stepId })).resolves.toMatchObject(changed);

    vi.mocked(inspectSketch).mockResolvedValueOnce({
      ...writingNote(null),
      data: { present: [], subject: "unrelated" },
    });

    await expect(
      checkLessonStep({
        input: {
          ...input,
          answer: { answer: original, kind: "activity" },
          attemptId: randomUUID(),
          retryRound: 0,
        },
        stepId,
      }),
    ).resolves.toMatchObject({
      result: { readings: { assessment: { right: false, subject: "unrelated" } } },
    });

    expect(inspectSketch).toHaveBeenCalledTimes(3);

    const read = await getPlayableLibraryLesson({ lessonId });

    expect(read?.status === "ready" && read.lesson.deferredPractice).toBeUndefined();
    await expect(db.$count(tables.attempts, eq(tables.attempts.stepId, stepId))).resolves.toBe(0);
  });
});

describe("a spoken practice", () => {
  it.each(["prepare", "record"] as const)(
    "defers before any model call if no assist remains at %s",
    async (action) => {
      const { send, userId, lessonId, runId, stepId } = await setupSpeech(true);

      await expect(send("prepare")).resolves.toMatchObject({ result: { practiceStatus: "ready" } });

      const count = getUsageRule({ kind: "assist", tier: "guest" }).day ?? 0;
      await usageRecordsFixture({ count, createdAt: new Date(), kind: "assist", userId });

      await expect(send(action)).resolves.toMatchObject({ result: { practiceStatus: "deferred" } });
      expect(transcribeSpeech).not.toHaveBeenCalled();

      await expect(
        completeLibraryLesson({ input: { runId, timeZone: "UTC" }, lessonId }),
      ).resolves.toMatchObject({ status: "completed" });

      await expect(getPlayableLibraryLesson({ lessonId })).resolves.toMatchObject({
        lesson: { deferredPractice: { runId, stepId } },
      });
    },
  );

  it("leaves the practice open without an attempt, and accepts only its recording after the lesson ends", async () => {
    const { send, stepId, runId, lessonId } = await setupSpeech();

    await expect(send("defer")).resolves.toMatchObject({ result: { practiceStatus: "deferred" } });

    await expect(
      completeLibraryLesson({ input: { runId, timeZone: "UTC" }, lessonId }),
    ).resolves.toMatchObject({ status: "completed" });

    await expect(getPlayableLibraryLesson({ lessonId })).resolves.toMatchObject({
      lesson: { deferredPractice: { runId, stepId } },
    });

    vi.mocked(transcribeSpeech).mockResolvedValueOnce({
      data: { text: "Vamos testar hoje?" },
      provenance: writingNote(null).provenance,
    });

    vi.mocked(giveWritingFeedback).mockRejectedValueOnce(new Error("unavailable"));

    await expect(send("record")).resolves.toMatchObject({
      result: { checked: false, readings: { kind: "speak", transcript: "Vamos testar hoje?" } },
    });

    const read = await getPlayableLibraryLesson({ lessonId });

    expect(read?.status === "ready" && read.lesson.deferredPractice).toBeUndefined();
    await expect(db.$count(tables.attempts, eq(tables.attempts.stepId, stepId))).resolves.toBe(0);
  });

  it("refuses typed transcripts, keeps silence open and restores a take without uploading twice", async () => {
    const { send, stepId, runId, lessonId } = await setupSpeech();

    await expect(
      check({
        answer: {
          answer: { kind: "assignment", pairs: { transcript: "Hi there" } },
          kind: "activity",
        },
        runId,
        stepId,
      }),
    ).resolves.toMatchObject({ status: "invalid" });

    await expect(send("prepare")).resolves.toMatchObject({ result: { practiceStatus: "ready" } });

    vi.mocked(transcribeSpeech)
      .mockResolvedValueOnce({ data: { text: "" }, provenance: writingNote(null).provenance })
      .mockResolvedValueOnce({
        data: { text: "Vamos testar hoje?" },
        provenance: writingNote(null).provenance,
      });

    await expect(send("record")).resolves.toMatchObject({ result: { practiceStatus: "noSpeech" } });

    const feedback = {
      explanation: "Define quando começar.",
      kind: "strength" as const,
      quote: "hoje",
    };

    vi.mocked(giveWritingFeedback).mockResolvedValueOnce(writingNote(feedback));
    const id = randomUUID();

    const result = {
      checked: false,
      readings: { feedback, kind: "speak", transcript: "Vamos testar hoje?" },
    };

    await expect(send("record", id)).resolves.toMatchObject({ result });
    await expect(send("record", id)).resolves.toMatchObject({ result });

    await expect(
      startLibraryLesson({ input: { runId, timeZone: "UTC" }, lessonId }),
    ).resolves.toMatchObject({ run: { answers: [{ result }] } });

    expect(transcribeSpeech).toHaveBeenCalledTimes(2);

    const run = foundRow(await db.query.learningEvents.findFirst({ where: { id: runId } }));

    expect(JSON.stringify(run.contentIds)).not.toContain(
      Buffer.from(ONE_SECOND_RECORDING).toString("base64"),
    );
  });
});
