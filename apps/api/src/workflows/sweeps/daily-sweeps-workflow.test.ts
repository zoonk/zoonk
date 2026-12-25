import { randomUUID } from "node:crypto";
import { LEVEL_TEST_LEVELS } from "@zoonk/ai/tasks/language/level-test-levels";
import { recordSourceChangeNotice } from "@zoonk/core/library/sources/source-change-notices";
import { workInSchool } from "@zoonk/core/schools/access/work-in-school";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { evaluationRunFixture } from "@zoonk/testing/fixtures/evaluation-runs";
import {
  goalFixture,
  planFixture,
  planItemFixture,
  plannedSkills,
} from "@zoonk/testing/fixtures/goals";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import {
  levelTestBankFixture,
  recordedLevelTestsFixture,
} from "@zoonk/testing/fixtures/level-tests";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture, mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { languageLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import {
  brandFixture,
  productFixture,
  productReleaseFixture,
} from "@zoonk/testing/fixtures/products";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  examBlueprintFixture,
  sourceFixture,
  unnoticedSourceChangeFixture,
} from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { sentenceFixture, wordFixture } from "@zoonk/testing/fixtures/words";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { MS_PER_DAY, MS_PER_MINUTE, MS_PER_WEEK } from "@zoonk/utils/date";
import { assert, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { mockHookConflict } from "../../../mocks/workflow";
import { getStartMock } from "../_test-utils/start-mock";
import { followUpsWorkflow } from "../follow-ups/follow-ups-workflow";
import { freshnessWorkflow } from "../freshness/freshness-workflow";
import { pictureChecksWorkflow } from "../images/picture-checks-workflow";
import { redrawRemovedPicturesWorkflow } from "../images/redraw-removed-pictures-workflow";
import { levelTestAudioWorkflow } from "../language/level-test-audio-workflow";
import { levelTestBankCheckWorkflow } from "../language/level-test-bank-check-workflow";
import { sentenceOrdersWorkflow } from "../language/sentence-orders-workflow";
import { SILENT_AUDIO_TOKEN, silentAudioWorkflow } from "../language/silent-audio-workflow";
import { skillLevelsWorkflow } from "../language/skill-levels-workflow";
import { getLessonClipsToken, lessonClipsWorkflow } from "../lessons/lesson-clips-workflow";
import {
  getGoalConnectionsToken,
  goalConnectionsWorkflow,
} from "../plans/goal-connections-workflow";
import { courseReleaseWorkflow } from "../products/course-release-workflow";
import { examNoticePlansWorkflow } from "../research/exam-notice-plans-workflow";
import { flaggedContentWorkflow } from "../review-flags/flagged-content-workflow";
import { dailySweepsWorkflow } from "./daily-sweeps-workflow";
import * as sweepSteps from "./steps/sweep-steps";

const LEARNERS_TO_RECALIBRATE = 20;

function scheduledRun() {
  return { executionId: randomUUID() };
}

function verificationFixture(expiresAt: Date) {
  return db
    .insert(tables.verifications)
    .values({ expiresAt, identifier: `sign-in-otp-${randomUUID()}@zoonk.test`, value: "123456:0" })
    .returning()
    .then(foundRow);
}

async function missedQuestionFixture() {
  const [skill, learner] = await Promise.all([skillFixture(), userFixture()]);
  const item = await itemFixture({ difficulty: 0, skillId: skill.id });

  await Promise.all([
    attemptFixture({
      answeredAt: new Date(Date.now() - MS_PER_MINUTE),
      isCorrect: false,
      itemId: item.id,
      userId: learner.id,
    }),
    db
      .insert(tables.anonymousFirstAnswers)
      .values(
        Array.from({ length: LEARNERS_TO_RECALIBRATE - 1 }, () => ({
          isCorrect: false,
          itemId: item.id,
        })),
      ),
  ]);

  return item;
}

function languageSkillFixture(attrs: Parameters<typeof skillFixture>[0] = {}) {
  return skillFixture({ level: "beginner", targetLanguage: "en", ...attrs });
}

/** A level test bank row; an empty `model` is a claim whose bank is still being written. */
function bankRow(checkedAt: Date | null, model = "test") {
  return {
    checkedAt,
    content: {},
    language: `x${crypto.randomUUID().slice(0, 8)}`,
    model,
    promptVersion: "test",
    runId: crypto.randomUUID(),
    targetLanguage: "es",
  };
}

describe(dailySweepsWorkflow, () => {
  it("reports a sweep that failed under its name, once the others are done, and counts it as nothing done", async () => {
    const error = new Error("Database unavailable");
    const sent = recordFailureReports();
    vi.spyOn(sweepSteps, "purgeMemoryFactsStep").mockRejectedValueOnce(error);

    const result = await dailySweepsWorkflow(scheduledRun());

    expect(result).toMatchObject({ memoryFactsPurged: 0, status: "swept" });

    expect(sent).toStrictEqual([
      {
        error,
        key: "facts",
        operation: "Workflow branch failed",
        tags: { "workflow.name": undefined, "workflow.run_id": "test-run-id" },
      },
    ]);
  });

  it("starts independent wording runs for each language still owed to existing goals", async () => {
    const [first, second, user] = await Promise.all([
      examBlueprintFixture({ language: "ru" }),
      examBlueprintFixture({ language: "ru" }),
      userFixture(),
    ]);

    await Promise.all(
      [first, second].map((exam) =>
        goalFixture({ examBlueprintId: exam.id, kind: "exam", language: "en", userId: user.id }),
      ),
    );

    await dailySweepsWorkflow(scheduledRun());

    for (const exam of [first, second]) {
      expect(start).toHaveBeenCalledWith(
        expect.any(Function),
        [{ examBlueprintId: exam.id, language: "en" }],
        { hook: { token: `exam-words:${exam.id}:en` } },
      );
    }
  });

  it("starts a notice repair for an exam learners are studying for", async () => {
    const [blueprint, user] = await Promise.all([examBlueprintFixture(), userFixture()]);

    const goal = await goalFixture({
      examBlueprintId: blueprint.id,
      kind: "exam",
      userId: user.id,
    });

    await planFixture({ goalId: goal.id });
    await dailySweepsWorkflow(scheduledRun());

    expect(start).toHaveBeenCalledWith(
      examNoticePlansWorkflow,
      [{ examBlueprintId: blueprint.id }],
      { hook: { token: `exam-notice-plans:${blueprint.id}` } },
    );
  });

  it("checks due exams and sources, deletes inactive guests, purges old memory and evaluation runs, recalibrates questions, starts the later check of lessons made ahead, deletes lesson versions replaced over a week ago and sign-in codes expired days ago", async () => {
    const now = Date.now();

    const [guest, learner, exam] = await Promise.all([
      userFixture(),
      userFixture(),
      // The sweep takes the latest due first, so other tests' due exams can't push this one out of
      // its batch.
      examBlueprintFixture({ nextCheckAt: new Date(now + MS_PER_DAY - 60_000) }),
    ]);

    await db
      .update(tables.users)
      .set({ createdAt: new Date(now - 60 * MS_PER_DAY), isAnonymous: true })
      .where(eq(tables.users.id, guest.id));

    const [oldCode, expiredCode] = await Promise.all([
      verificationFixture(new Date(now - 2 * MS_PER_DAY)),
      verificationFixture(new Date(now - 60_000)),
      memoryFactFixture({
        deletedAt: new Date(now - 40 * MS_PER_DAY),
        status: "deleted",
        userId: learner.id,
      }),
      missedQuestionFixture(),
      evaluationRunFixture({ createdAt: new Date(now - 31 * MS_PER_DAY) }),
      libraryLessonFixture({ contentStatus: "completed" }).then((replacedIn) =>
        libraryStepFixture({
          lessonId: replacedIn.id,
          position: 0,
          retiredAt: new Date(now - MS_PER_WEEK - MS_PER_DAY),
        }),
      ),
    ]);

    const [expiredSession, oldAccessRecord] = await Promise.all([
      db
        .insert(tables.sessions)
        .values({ expiresAt: new Date(now - MS_PER_DAY), token: randomUUID(), userId: learner.id })
        .returning()
        .then(foundRow),
      db
        .insert(tables.accessRecords)
        .values({
          createdAt: new Date(now - 200 * MS_PER_DAY),
          id: randomUUID(),
          ipAddress: "203.0.113.1",
          userId: learner.id,
        })
        .returning()
        .then(foundRow),
    ]);

    const result = await dailySweepsWorkflow(scheduledRun());
    assert(result.status === "swept");

    expect(result.sessionsPurged).toBeGreaterThanOrEqual(1);
    expect(result.accessRecordsPurged).toBeGreaterThanOrEqual(1);

    await expect(
      db.query.sessions.findFirst({ where: { id: expiredSession.id } }),
    ).resolves.toBeUndefined();

    await expect(
      db.query.accessRecords.findFirst({ where: { id: oldAccessRecord.id } }),
    ).resolves.toBeUndefined();

    expect(result.guestsDeleted).toBeGreaterThanOrEqual(1);
    expect(result.memoryFactsPurged).toBeGreaterThanOrEqual(1);
    expect(result.itemsRecalibrated).toBeGreaterThanOrEqual(1);
    expect(result.evaluationRunsPurged).toBeGreaterThanOrEqual(1);
    expect(result.retiredStepsDeleted).toBeGreaterThanOrEqual(1);
    expect(result.verificationsPurged).toBeGreaterThanOrEqual(1);

    await expect(
      Promise.all([
        db.query.verifications.findFirst({ where: { id: oldCode.id } }),
        db.query.verifications.findFirst({ where: { id: expiredCode.id } }),
      ]),
    ).resolves.toStrictEqual([undefined, expect.objectContaining({ id: expiredCode.id })]);

    expect(start).toHaveBeenCalledWith(
      freshnessWorkflow,
      [{ examBlueprintId: exam.id, kind: "exam" }],
      { hook: { token: `freshness:exam:${exam.id}` } },
    );

    expect(result.freshnessChecks).toBeGreaterThanOrEqual(1);
  });

  it("forgets a list a school brought once its month to undo it is over", async () => {
    const { id } = await organizationFixture();
    const old = new Date(Date.now() - 31 * MS_PER_DAY);

    await db
      .insert(tables.schools)
      .values({ id, name: "Riverbend School", place: "US", timeZone: "UTC" });

    await workInSchool(id, async ({ db: client }) => {
      const list = foundRow(
        await client
          .insert(tables.schoolImports)
          .values({ content: "", fileName: "list.csv", savedAt: old, state: "saved" })
          .returning(),
      );

      await client
        .insert(tables.schoolDues)
        .values({ dueAt: old, kind: "forgetList", rowId: list.id });
    });

    await dailySweepsWorkflow(scheduledRun());

    await expect(
      workInSchool(id, async ({ db: client }) => [
        await client.$count(tables.schoolImports),
        await client.$count(tables.schoolDues),
      ]),
    ).resolves.toStrictEqual([0, 0]);
  });

  it("starts the follow-ups of learners whose owed work no run took", async () => {
    const [waiting, recent] = await Promise.all([userFixture(), userFixture()]);

    await db.insert(tables.followUps).values([
      {
        input: { language: "en" },
        key: "en",
        kind: "findMistakePattern",
        requestedAt: new Date(Date.now() - MS_PER_DAY),
        userId: waiting.id,
      },
      { input: { language: "en" }, key: "en", kind: "findMistakePattern", userId: recent.id },
    ]);

    const result = await dailySweepsWorkflow(scheduledRun());
    assert(result.status === "swept");

    expect(start).toHaveBeenCalledWith(followUpsWorkflow, [{ userId: waiting.id }], {
      hook: { token: `follow-ups:${waiting.id}` },
    });

    expect(start).not.toHaveBeenCalledWith(
      followUpsWorkflow,
      [{ userId: recent.id }],
      expect.anything(),
    );

    expect(result.followUpsStarted).toBeGreaterThanOrEqual(1);
  });

  it("starts the update of a followed course its product's announced release, now out, left behind", async () => {
    const brand = await brandFixture();
    const product = await productFixture({ organizationId: brand.id });

    const [taught] = await Promise.all([
      productReleaseFixture({
        productId: product.id,
        releasedAt: new Date(Date.now() - 400 * MS_PER_DAY),
      }),
      productReleaseFixture({
        productId: product.id,
        releasedAt: new Date(Date.now() - MS_PER_DAY),
      }),
    ]);

    const course = await courseFixture({
      organizationId: brand.id,
      productId: product.id,
      productReleaseId: taught.id,
    });

    const user = await userFixture();
    await goalFixture({ primaryCourseId: course.id, userId: user.id });

    await dailySweepsWorkflow(scheduledRun());

    expect(start).toHaveBeenCalledWith(courseReleaseWorkflow, [{ courseId: course.id }], {
      hook: { token: `course-release:${course.id}` },
    });
  });

  it("starts the check of pictures still owing one, such as a picture whose storing step failed before starting it", async () => {
    const [owed, checked] = await Promise.all([
      // The sweep takes the longest-owed first, so other tests' owed pictures can't push this one out
      // of its batch.
      mediaAssetFixture({ checkOwedAt: new Date(Date.now() - 30 * MS_PER_DAY) }),
      mediaAssetFixture({ checkOwedAt: null }),
    ]);

    const result = await dailySweepsWorkflow(scheduledRun());
    assert(result.status === "swept");

    const started = getStartMock()
      .mock.calls.filter(([workflow]) => workflow === pictureChecksWorkflow)
      .flatMap(([, args]) => (args as [{ assetIds: string[] }])[0].assetIds);

    expect(started).toContain(owed.id);
    expect(started).not.toContain(checked.id);
    expect(result.pictureChecks).toBe(started.length);
  });

  it("draws a lost picture again from its lesson, until its tries run out", async () => {
    const [lost, triedOut] = await Promise.all([libraryLessonFixture(), libraryLessonFixture()]);
    // The longest-lost come first, so other tests' screens can't push these out of the batch.
    const removedAt = new Date(Date.now() - 30 * MS_PER_DAY);

    const [lostStep] = await Promise.all([
      libraryStepFixture({ lessonId: lost.id, pictureRemovedAt: removedAt }),
      libraryStepFixture({ lessonId: triedOut.id, pictureRedraws: 2, pictureRemovedAt: removedAt }),
    ]);

    const result = await dailySweepsWorkflow(scheduledRun());
    assert(result.status === "swept");

    const started = getStartMock()
      .mock.calls.filter(([workflow]) => workflow === redrawRemovedPicturesWorkflow)
      .map(([, args]) => (args as [{ lessonId: string; stepIds: string[] }])[0]);

    expect(started).toContainEqual({
      analytics: { contentScope: "shared" },
      lessonId: lost.id,
      stepIds: [lostStep.id],
    });

    expect(started.map(({ lessonId }) => lessonId)).not.toContain(triedOut.id);
    expect(result.pictureRedraws).toBe(started.length);
  });

  it("starts a token-owned check for each level test bank stored before questions were checked", async () => {
    const [owed, checked, writing] = [bankRow(null), bankRow(new Date()), bankRow(null, "")];
    await db.insert(tables.languageLevelTests).values([owed, checked, writing]);

    const result = await dailySweepsWorkflow(scheduledRun());
    assert(result.status === "swept");

    const runs = getStartMock().mock.calls.filter(
      ([workflow]) => workflow === levelTestBankCheckWorkflow,
    );

    const started = runs.map(
      ([, args]) => (args as [{ pair: { language: string } }])[0].pair.language,
    );

    expect(started).toContain(owed.language);
    expect(started).not.toContain(checked.language);
    expect(started).not.toContain(writing.language);
    expect(result.levelTestBankChecks).toBe(started.length);

    expect(runs.find(([, args]) => JSON.stringify(args).includes(owed.language))).toStrictEqual([
      levelTestBankCheckWorkflow,
      [{ pair: { language: owed.language, targetLanguage: "es" } }],
      { hook: { token: `level-test-bank-check:${owed.language}:es` } },
    ]);
  });

  it("starts a token-owned voicing run for each bank still owing audio, up to its third failed run", async () => {
    const [owed, voiced, exhausted] = [
      { ...bankRow(new Date()), audioOwedAt: new Date() },
      { ...bankRow(new Date()), audioOwedAt: null },
      { ...bankRow(new Date()), audioFailures: 3, audioOwedAt: new Date() },
    ];

    await db.insert(tables.languageLevelTests).values([owed, voiced, exhausted]);

    const result = await dailySweepsWorkflow(scheduledRun());
    assert(result.status === "swept");

    const runs = getStartMock().mock.calls.filter(
      ([workflow]) => workflow === levelTestAudioWorkflow,
    );

    const started = runs.map(
      ([, args]) => (args as [{ pair: { language: string } }])[0].pair.language,
    );

    expect(started).toContain(owed.language);
    expect(started).not.toContain(voiced.language);
    expect(started).not.toContain(exhausted.language);
    expect(result.levelTestAudio).toBe(started.length);

    expect(runs.find(([, args]) => JSON.stringify(args).includes(owed.language))).toStrictEqual([
      levelTestAudioWorkflow,
      [{ pair: { language: owed.language, targetLanguage: "es" } }],
      { hook: { token: `level-test-audio:${owed.language}:es` } },
    ]);
  });

  it("removes the placement questions learners' answers show to be wrong", async () => {
    const { pair, runId } = await levelTestBankFixture({ levels: LEVEL_TEST_LEVELS });

    await recordedLevelTestsFixture({
      count: 20,
      pair,
      picks: {
        "listening-B1-1": null,
        "listening-B2-0": 0,
        "listening-C1-0": 0,
        "reading-B1-0": 1,
        "reading-B2-0": 0,
        "reading-C1-0": 0,
      },
      runId,
      startScore: 4,
    });

    const result = await dailySweepsWorkflow(scheduledRun());
    assert(result.status === "swept");

    const bank = foundRow(await db.query.languageLevelTests.findFirst({ where: { ...pair } }));

    expect(result.levelTestQuestionsRemoved).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(bank.content)).not.toContain('"reading-B1-0"');
  });

  it("starts voicing every silent word and sentence a voice can speak, even one no lesson links", async () => {
    const organization = await organizationFixture();

    const [tile, sentence] = await Promise.all([
      wordFixture({ organizationId: organization.id, targetLanguage: "fr" }),
      sentenceFixture({ organizationId: organization.id, targetLanguage: "es" }),
    ]);

    const result = await dailySweepsWorkflow(scheduledRun());
    assert(result.status === "swept");

    const run = getStartMock().mock.calls.find(([workflow]) => workflow === silentAudioWorkflow);
    assert(run);

    const [, args, options] = run;
    const [{ items }] = args as [{ items: { id: string; kind: string }[] }];

    expect(items).toContainEqual({ id: tile.id, kind: "word" });
    expect(items).toContainEqual({ id: sentence.id, kind: "sentence" });
    expect(result.silentAudio).toBe(items.length);
    expect(options).toStrictEqual({ hook: { token: SILENT_AUDIO_TOKEN } });
  });

  it("starts a separate token-owned run for each lesson still owing word orders", async () => {
    const [owed, alsoOwed, written, failing] = await Promise.all([
      languageLessonFixture(),
      languageLessonFixture(),
      languageLessonFixture(),
      languageLessonFixture(),
    ]);

    await Promise.all([
      db
        .update(tables.lessonSentences)
        .set({ ordersOwedAt: new Date(Date.now() - 30 * MS_PER_DAY) })
        .where(eq(tables.lessonSentences.lessonId, owed.lesson.id)),
      db
        .update(tables.lessonSentences)
        .set({ ordersOwedAt: null })
        .where(eq(tables.lessonSentences.lessonId, written.lesson.id)),
      db
        .update(tables.lessons)
        .set({ sentenceOrdersAttempts: 8 })
        .where(eq(tables.lessons.id, failing.lesson.id)),
    ]);

    const result = await dailySweepsWorkflow(scheduledRun());
    assert(result.status === "swept");

    const runs = getStartMock().mock.calls.filter(
      ([workflow]) => workflow === sentenceOrdersWorkflow,
    );

    const started = runs.map(([, args]) => (args as [{ lessonId: string }])[0].lessonId);

    expect(started).toContain(owed.lesson.id);
    expect(started).toContain(alsoOwed.lesson.id);
    expect(started).not.toContain(written.lesson.id);
    expect(started).not.toContain(failing.lesson.id);
    expect(result.sentenceOrders).toBe(started.length);

    for (const [, args, options] of runs) {
      const [{ lessonId }] = args as [{ lessonId: string }];

      expect(args).toStrictEqual([{ lessonId, wait: "later" }]);

      expect(options).toStrictEqual({ hook: { token: `sentence-orders:${lessonId}` } });
    }
  });

  it("starts a token-owned run for each lesson with a screen still owing its clips", async () => {
    const [owed, voiced, failing, retired] = await Promise.all([
      libraryLessonFixture(),
      libraryLessonFixture(),
      libraryLessonFixture(),
      libraryLessonFixture(),
    ]);

    const screen = {
      content: {
        cue: "Ask the price.",
        partner: "Shopkeeper",
        thread: [{ speaker: "them", text: "¿Algo más?" }],
      },
      kind: "reply",
    } as const;

    await Promise.all([
      libraryStepFixture({ ...screen, clipsOwedAt: new Date(), lessonId: owed.id, position: 0 }),
      libraryStepFixture({ ...screen, clipsOwedAt: null, lessonId: voiced.id, position: 0 }),
      libraryStepFixture({
        ...screen,
        clipFailures: 3,
        clipsOwedAt: new Date(),
        lessonId: failing.id,
        position: 0,
      }),
      libraryStepFixture({
        ...screen,
        clipsOwedAt: new Date(),
        lessonId: retired.id,
        position: 0,
        retiredAt: new Date(),
      }),
    ]);

    const result = await dailySweepsWorkflow(scheduledRun());
    assert(result.status === "swept");

    const runs = getStartMock().mock.calls.filter(([workflow]) => workflow === lessonClipsWorkflow);
    const started = runs.map(([, args]) => (args as [{ lessonId: string }])[0].lessonId);

    expect(started).toContain(owed.id);
    expect(started).not.toContain(voiced.id);
    expect(started).not.toContain(failing.id);
    expect(started).not.toContain(retired.id);
    expect(result.lessonClips).toBe(started.length);

    expect(
      runs.find(([, args]) => (args as [{ lessonId: string }])[0].lessonId === owed.id),
    ).toStrictEqual([
      lessonClipsWorkflow,
      [{ lessonId: owed.id }],
      { hook: { token: getLessonClipsToken(owed.id) } },
    ]);
  });

  it("prioritizes the lessons learners played most recently over older debt and unplayed lessons", async () => {
    const [recent, older, unplayed, user] = await Promise.all([
      languageLessonFixture(),
      languageLessonFixture(),
      languageLessonFixture(),
      userFixture(),
    ]);

    const now = Date.now();

    await Promise.all([
      db
        .update(tables.lessonSentences)
        .set({ ordersOwedAt: new Date(now - 60 * MS_PER_DAY) })
        .where(eq(tables.lessonSentences.lessonId, unplayed.lesson.id)),
      learningEventFixture({
        contentIds: { lessonId: recent.lesson.id },
        endedAt: new Date(now - MS_PER_DAY),
        userId: user.id,
      }),
      learningEventFixture({
        contentIds: { lessonId: recent.lesson.id },
        endedAt: new Date(now - 30 * MS_PER_DAY),
        userId: user.id,
      }),
      learningEventFixture({
        contentIds: { lessonId: older.lesson.id },
        endedAt: new Date(now - 2 * MS_PER_DAY),
        userId: user.id,
      }),
    ]);

    await dailySweepsWorkflow(scheduledRun());

    const started = getStartMock()
      .mock.calls.filter(([workflow]) => workflow === sentenceOrdersWorkflow)
      .map(([, args]) => (args as [{ lessonId: string }])[0].lessonId)
      .filter((id) => [recent.lesson.id, older.lesson.id, unplayed.lesson.id].includes(id));

    expect(started).toStrictEqual([recent.lesson.id, older.lesson.id, unplayed.lesson.id]);
  });

  it("starts one repair for a lesson an old writer finishes after migration", async () => {
    const [first, second] = await Promise.all([languageLessonFixture(), languageLessonFixture()]);

    await db
      .update(tables.lessonSentences)
      .set({ lessonId: first.lesson.id, position: 1 })
      .where(
        matching.lessonSentences({ lessonId: second.lesson.id, sentenceId: second.sentence.id }),
      );

    await dailySweepsWorkflow(scheduledRun());

    const started = getStartMock()
      .mock.calls.filter(([workflow]) => workflow === sentenceOrdersWorkflow)
      .map(([, args]) => (args as [{ lessonId: string }])[0].lessonId);

    expect(started.filter((id) => id === first.lesson.id)).toStrictEqual([first.lesson.id]);
    expect(started).not.toContain(second.lesson.id);
  });

  it("starts one run tagging the skills without a level or a mode that a language plan or a shared language graph uses", async () => {
    const [user, inItem, inGraph, survivor, levelOnly, tagged, exhausted, learnOnly, sharedOnly] =
      await Promise.all([
        userFixture(),
        languageSkillFixture(),
        languageSkillFixture(),
        languageSkillFixture(),
        languageSkillFixture({ cefrLevel: "A1" }),
        languageSkillFixture({ cefrLevel: "A1", mainMode: "reading" }),
        languageSkillFixture({ cefrAttempts: 8 }),
        languageSkillFixture(),
        languageSkillFixture(),
      ]);

    const [merged, languageGoal, learnGoal] = await Promise.all([
      languageSkillFixture({ mergedIntoId: survivor.id }),
      goalFixture({ kind: "language", targetLanguage: "en", userId: user.id }),
      goalFixture({ userId: user.id }),
    ]);

    const [languagePlan] = await Promise.all([
      planFixture({
        goalId: languageGoal.id,
        graph: { skills: plannedSkills([inGraph, levelOnly, tagged]) },
      }),
      planFixture({ goalId: learnGoal.id, graph: { skills: plannedSkills([learnOnly]) } }),
      db
        .insert(tables.languageSkillGraphs)
        .values({
          generatedAt: new Date(),
          graph: { skills: plannedSkills([sharedOnly]) },
          model: "test",
          promptKey: randomUUID(),
          promptVersion: "test",
          runId: "test",
        })
        .returning()
        .then(foundRow),
    ]);

    await Promise.all(
      [inItem, merged, exhausted].map((skill, position) =>
        planItemFixture({ planId: languagePlan.id, position, skillId: skill.id }),
      ),
    );

    const result = await dailySweepsWorkflow(scheduledRun());
    assert(result.status === "swept");

    const runs = getStartMock().mock.calls.filter(([workflow]) => workflow === skillLevelsWorkflow);

    expect(runs).toHaveLength(1);

    const [, args, options] = runs[0] ?? [];
    const [{ skillIds, wait }] = args as [{ skillIds: string[]; wait: string }];

    expect(skillIds).toStrictEqual(
      expect.arrayContaining([inItem.id, inGraph.id, survivor.id, levelOnly.id, sharedOnly.id]),
    );

    for (const skill of [merged, tagged, exhausted, learnOnly]) {
      expect(skillIds).not.toContain(skill.id);
    }

    expect(wait).toBe("later");
    expect(options).toStrictEqual({ hook: { token: "skill-levels:sweep" } });
    expect(result.skillLevels).toBe(skillIds.length);
  });

  it("starts writing the sentences each narrow goal's plan still owes, once per goal", async () => {
    const user = await userFixture();
    const skill = await skillFixture();
    const graph = { skills: plannedSkills([skill]) };

    const [owedGoal, checkedGoal, fieldGoal] = await Promise.all([
      goalFixture({ details: { breadth: "bounded" }, userId: user.id }),
      goalFixture({ details: { breadth: "bounded" }, userId: user.id }),
      goalFixture({ details: { breadth: "field" }, userId: user.id }),
    ]);

    await Promise.all([
      planFixture({ goalId: owedGoal.id, graph }),
      planFixture({ connectionsCheckedAt: new Date(), goalId: checkedGoal.id, graph }),
      planFixture({ goalId: fieldGoal.id, graph }),
    ]);

    const result = await dailySweepsWorkflow(scheduledRun());
    assert(result.status === "swept");

    const goalIds = getStartMock()
      .mock.calls.filter(([workflow]) => workflow === goalConnectionsWorkflow)
      .map(([, args]) => (args as [{ goalId: string }])[0].goalId);

    expect(goalIds).toContain(owedGoal.id);
    expect(goalIds).not.toContain(checkedGoal.id);
    expect(goalIds).not.toContain(fieldGoal.id);

    expect(getStartMock()).toHaveBeenCalledWith(
      goalConnectionsWorkflow,
      [{ goalId: owedGoal.id }],
      { hook: { token: getGoalConnectionsToken(owedGoal.id) } },
    );
  });

  it("starts the rewrite of what a changed source left flagged", async () => {
    const [law, lesson] = await Promise.all([
      sourceFixture({ language: "pt", title: "Lei nº 8.112, de 11 de dezembro de 1990" }),
      libraryLessonFixture({ contentStatus: "completed" }),
    ]);

    await libraryStepFixture({
      generatedAt: new Date(Date.now() - MS_PER_DAY),
      lessonId: lesson.id,
      sourceId: law.id,
    });

    const owed = await unnoticedSourceChangeFixture({ previousHash: "old", sourceId: law.id });

    await recordSourceChangeNotice({
      ...owed,
      contentHash: "new",
      fields: ["text"],
      language: "pt",
      message: "A lei mudou.",
      provenance: { generatedAt: new Date(), model: "test", promptVersion: "v1", runId: "r1" },
      sourceId: law.id,
    });

    await expect(dailySweepsWorkflow(scheduledRun())).resolves.toMatchObject({
      flaggedContentStarted: true,
    });

    expect(start).toHaveBeenCalledWith(flaggedContentWorkflow, [{}]);
  });

  it("starts nothing when another delivery of the same scheduled run already took it", async () => {
    const executionId = randomUUID();

    await examBlueprintFixture({ nextCheckAt: new Date(Date.now() + MS_PER_DAY - 60_000) });

    mockHookConflict(
      { returnValue: Promise.resolve(null), runId: "first-delivery" },
      { tokens: new RegExp(`^daily-sweeps:${executionId}$`, "u") },
    );

    await expect(dailySweepsWorkflow({ executionId })).resolves.toStrictEqual({
      runId: "first-delivery",
      status: "alreadyRan",
    });

    expect(start).not.toHaveBeenCalled();
  });

  it("sweeps the next scheduled run while the one before still holds its own", async () => {
    mockHookConflict(
      { returnValue: Promise.resolve(null), runId: "yesterdays-sweep" },
      { tokens: /^daily-sweeps:yesterdays-execution$/u },
    );

    await expect(dailySweepsWorkflow(scheduledRun())).resolves.toMatchObject({ status: "swept" });
  });

  it("counts a sweep that failed as nothing and still runs the others", async () => {
    const [exam] = await Promise.all([
      // The sweep takes the latest due first, so other tests' due exams can't push this one out of
      // its batch.
      examBlueprintFixture({ nextCheckAt: new Date(Date.now() + MS_PER_DAY - 60_000) }),
      evaluationRunFixture({ createdAt: new Date(Date.now() - 31 * MS_PER_DAY) }),
    ]);

    getStartMock().mockImplementation(async (workflow) => {
      if (workflow === freshnessWorkflow) {
        throw new Error("Queue unavailable");
      }

      return { runId: "started-run" } as Awaited<ReturnType<typeof start>>;
    });

    const result = await dailySweepsWorkflow(scheduledRun());
    assert(result.status === "swept");

    expect(start).toHaveBeenCalledWith(
      freshnessWorkflow,
      [{ examBlueprintId: exam.id, kind: "exam" }],
      { hook: { token: `freshness:exam:${exam.id}` } },
    );

    expect(result.freshnessChecks).toBe(0);
    expect(result.evaluationRunsPurged).toBeGreaterThanOrEqual(1);
  });
});
