import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { claimCourseCertificate } from "../certificates/claim-course-certificate";
import { listPathLessons, startInstrumentGoal } from "../goals/_test-utils/instrument-goal";
import { startTestOut } from "../learner/test-out/start-test-out";
import { partSkillKey } from "../library/instruments/play-contract";
import { getGoalPath } from "../plans/get-goal-plan";
import { startGoalFromPathLink } from "../plans/start-goal-from-plan-link";
import { addAreaPracticeBlock } from "../sessions/add-area-practice-block";
import { getStudyBlock } from "../sessions/get-study-block";
import { readNext, skippedStop, startedStop } from "../stops/_test-utils/play-stop";
import { answerPathOnboardingQuestion } from "../view-models/onboarding/answer-onboarding-question";
import {
  findLessonSet,
  findPlaySet,
  finishSet,
  goPastInstrumentLesson,
  openLesson,
  playInstrumentLesson,
  playedAll,
  sendSet,
} from "./_test-utils/play-as-learner";

const NOW = new Date("2026-09-30T12:00:00Z");

async function startLearner() {
  freezeClock(NOW);
  const { goal, user } = await startInstrumentGoal();
  await db.update(tables.goals).set({ planRevealedAt: NOW }).where(eq(tables.goals.id, goal.id));
  return { goalId: goal.id, userId: user.id };
}

/** Someone who opened a friend's plan and started it. */
async function startFromLink() {
  const friend = await startLearner();
  const plan = foundRow(await db.query.plans.findFirst({ where: { goalId: friend.goalId } }));
  const user = await signInLearner();

  const start = () => startGoalFromPathLink({ input: { timeZone: "UTC" }, planId: plan.id });
  const started = await start();

  if (started.status !== "created") {
    throw new Error(`Expected a goal from the link, got ${started.status}`);
  }

  return { goalId: started.goal.id, start, userId: user.id };
}

function tomorrow() {
  vi.setSystemTime(new Date(NOW.getTime() + MS_PER_DAY));
}

/** The goal's next lessons, played one after the other as well as `heard` says. */
async function playLessons({ goalId, heard }: { goalId: string; heard: readonly number[] }) {
  for (const share of heard) {
    // oxlint-disable-next-line no-await-in-loop -- A learner plays one lesson at a time.
    const { nextKey } = await readNext(goalId);
    // oxlint-disable-next-line no-await-in-loop -- A learner plays one lesson at a time.
    await startedStop({ goalId, stopKey: nextKey ?? "" });

    // oxlint-disable-next-line no-await-in-loop -- A learner plays one lesson at a time.
    await playInstrumentLesson({ heard: share, lessonId: (nextKey ?? "").replace("lesson:", "") });
  }
}

/** Finishes every lesson of the path, with something played only in the last `played` of them. */
async function passLessons({ goalId, played }: { goalId: string; played: number }) {
  const items = await listPathLessons(goalId);
  const lessons = items.flatMap((item) => (item.kind === "lesson" && item.lessonId) || []);
  const last = lessons.pop() ?? "";
  const { userId } = foundRow(await db.query.goals.findFirst({ where: { id: goalId } }));

  await db
    .update(tables.planItems)
    .set({ completedAt: NOW, status: "done" })
    .where(matching.planItems({ lessonId: { in: [...lessons] }, plan: { goalId } }));

  const skills = await db.query.lessonSkills.findMany({
    where: { lessonId: { in: lessons.slice(lessons.length - Math.max(0, played - 1)) } },
  });

  await Promise.all(skills.map(({ skillId }) => attemptFixture({ skillId, userId })));
  await (played > 0 ? playInstrumentLesson({ lessonId: last }) : goPastInstrumentLesson(last));
}

async function startNextSet({ goalId, kind }: { goalId: string; kind: "practice" | "review" }) {
  const { nextKey } = await readNext(goalId);
  await startedStop({ goalId, stopKey: nextKey ?? "" });

  const block = foundRow(
    await db.query.studySessionBlocks.findFirst({
      where: { kind, session: { goalId }, status: "active" },
    }),
  );

  return { ...block, blockId: block.id, fields: await findPlaySet(block.id) };
}

/** Leaves the set that closes the stage for later. */
async function passSet(goalId: string) {
  const { nextKey } = await readNext(goalId);
  await skippedStop({ goalId, stopKey: nextKey ?? "" });
}

async function readProgress(userId: string) {
  const [attempts, mistakes, progress, skills] = await Promise.all([
    db.$count(tables.attempts, eq(tables.attempts.userId, userId)),
    db.$count(tables.mistakes, eq(tables.mistakes.userId, userId)),
    db.query.userProgress.findFirst({ where: { userId } }),
    db.query.learnerSkills.findMany({ orderBy: { skillId: "asc" }, where: { userId } }),
  ]);

  return {
    attempts,
    brainPower: Number(progress?.totalBrainPower ?? 0),
    mistakes,
    reps: skills.map((skill) => skill.reps),
  };
}

describe("an instrument from day to day", () => {
  it("brings back what was played yesterday, the least heard first, once today's lesson is done", async () => {
    const { goalId } = await startLearner();
    await playLessons({ goalId, heard: [1, 0.2] });
    await passSet(goalId);

    await expect(readNext(goalId)).resolves.toMatchObject({ review: null });

    tomorrow();
    await playLessons({ goalId, heard: [1] });

    const next = await readNext(goalId);

    expect(next.review).toMatchObject({ key: next.nextKey, questions: null, status: "todo" });

    const review = await startNextSet({ goalId, kind: "review" });
    const skills = review.fields.parts.map((part) => partSkillKey(part.key));

    expect(skills.length).toBeGreaterThan(0);
    expect(skills.length).toBeLessThanOrEqual(3);

    const view = await getStudyBlock(review);

    expect(view).toMatchObject({
      detail: { play: { instrument: { id: "guitar" } } },
      status: "ready",
    });

    const finished = await finishSet({ ...review, played: playedAll(review.fields) });

    expect(finished.status).toBe("ready");

    await expect(readNext(goalId)).resolves.toMatchObject({
      review: { questions: null, status: "done" },
    });
  });

  it("closes a stage with a set from its lessons and goes on to the next one", async () => {
    const { goalId, userId } = await startLearner();
    await playLessons({ goalId, heard: [1, 1] });

    const practice = await startNextSet({ goalId, kind: "practice" });
    const items = await listPathLessons(goalId);
    const lessons = items.filter((item) => item.kind === "lesson");

    const taught = await db.query.lessons.findMany({
      where: { id: { in: lessons.slice(0, 2).flatMap((item) => item.lessonId ?? []) } },
    });

    const taughtKeys = new Set(taught.map((lesson) => lesson.identityKey.split(":").at(-1)));
    const played = practice.fields.parts.map((part) => partSkillKey(part.key));

    expect(new Set(played).size).toBeGreaterThan(1);
    expect(played.every((key) => taughtKeys.has(key))).toBe(true);

    await finishSet({ ...practice, played: playedAll(practice.fields) });

    await expect(readNext(goalId)).resolves.toMatchObject({
      nextKey: `lesson:${lessons[2]?.lessonId}`,
    });

    await expect(readProgress(userId)).resolves.toMatchObject({ mistakes: 0 });
  });

  it("plays a friend's shared plan as it plays one's own", async () => {
    const { goalId, userId } = await startFromLink();

    await answerPathOnboardingQuestion({ goalId, input: { level: "basic", question: "level" } });
    const items = await listPathLessons(goalId);
    const lessons = items.filter((item) => item.kind === "lesson");

    expect(lessons.filter((item) => item.status === "testedOut")).toHaveLength(8);
    expect(items.map((item) => item.kind)).not.toContain("boss");

    await playLessons({ goalId, heard: [1, 1, 1, 1] });
    const practice = await startNextSet({ goalId, kind: "practice" });
    await finishSet({ ...practice, played: playedAll(practice.fields) });
    tomorrow();
    await playLessons({ goalId, heard: [1] });

    await expect(readNext(goalId)).resolves.toMatchObject({ review: { status: "todo" } });
    await expect(readProgress(userId)).resolves.toMatchObject({ mistakes: 0 });
  });

  it("opens the plan a learner already plays from a friend's link", async () => {
    const { goalId, start, userId } = await startFromLink();
    await db.update(tables.goals).set({ sourcePlanId: null }).where(eq(tables.goals.id, goalId));

    await expect(start()).resolves.toMatchObject({
      goal: { id: goalId, isActive: true },
      status: "existing",
    });

    await expect(db.$count(tables.goals, eq(tables.goals.userId, userId))).resolves.toBe(1);
  });

  it("certifies the whole path from its lessons, which no challenge follows", async () => {
    const { goalId, userId } = await startLearner();
    await passLessons({ goalId, played: 13 });

    await expect(db.query.certificates.findMany({ where: { userId } })).resolves.toMatchObject([
      { details: { lessonsStudied: 13 }, key: goalId, title: "Guitar" },
    ]);
  });

  it("plays a chapter's lessons again as a set, on a tap of its Practice", async () => {
    const { goalId } = await startLearner();
    await playLessons({ goalId, heard: [1, 0.2] });
    const [first] = await listPathLessons(goalId);

    const practice = await addAreaPracticeBlock({
      goalId,
      input: { areaId: first?.chapterId ?? "" },
    });

    if (practice.status !== "ready") {
      throw new Error(`Expected a practice, got ${practice.status}`);
    }

    const set = { blockId: practice.block.id, sessionId: practice.sessionId };
    const fields = await findPlaySet(set.blockId);

    expect(new Set(fields.parts.map((part) => partSkillKey(part.key))).size).toBe(2);

    await expect(finishSet({ ...set, played: playedAll(fields) })).resolves.toMatchObject({
      status: "ready",
    });
  });

  it("finishes a set played along with no microphone, and brings it back soonest", async () => {
    const { goalId, userId } = await startLearner();
    await playLessons({ goalId, heard: [1, 1] });
    const practice = await startNextSet({ goalId, kind: "practice" });

    const finished = await finishSet({
      ...practice,
      played: playedAll(practice.fields, { listened: false }),
    });

    expect(finished.status).toBe("ready");

    const skills = await db.query.learnerSkills.findMany({ where: { userId } });

    expect(skills.some((skill) => skill.lapses > 0)).toBe(true);
    await expect(readProgress(userId)).resolves.toMatchObject({ mistakes: 0 });
  });
});

describe("what no written question or picture can do for an instrument", () => {
  it("offers no test or next level, and draws no map of a finished block", async () => {
    const { goalId, userId } = await startLearner();
    await playLessons({ goalId, heard: [1, 1] });
    const practice = await startNextSet({ goalId, kind: "practice" });
    await finishSet({ ...practice, played: playedAll(practice.fields) });

    const path = await getGoalPath(goalId);

    expect(path).toMatchObject({ plan: { course: { nextLevel: null }, placementTest: null } });

    const items = await listPathLessons(goalId);
    const chapterId = items.find((item) => item.status === "todo")?.chapterId ?? "";

    await expect(startTestOut({ goalId, scope: { chapterId } })).resolves.toStrictEqual({
      status: "nothingToSkip",
    });

    await expect(
      db.$count(tables.followUps, matching.followUps({ kind: "makeChapterMindMap", userId })),
    ).resolves.toBe(0);
  });
});

describe("a build that can't play a set", () => {
  it("earns no certificate for a course it went through with nothing played", async () => {
    const { goalId, userId } = await startLearner();
    await passLessons({ goalId, played: 0 });

    await expect(claimCourseCertificate(goalId)).resolves.toStrictEqual({ status: "notFinished" });

    await expect(
      db.$count(tables.certificates, eq(tables.certificates.userId, userId)),
    ).resolves.toBe(0);
  });

  it("goes from a stage's last lesson to the next stage when none of its sets was played", async () => {
    const { goalId, userId } = await startLearner();
    const items = await listPathLessons(goalId);
    const lessons = items.filter((item) => item.kind === "lesson");

    for (const lesson of lessons.slice(0, 2)) {
      // oxlint-disable-next-line no-await-in-loop -- A learner plays one lesson at a time.
      await goPastInstrumentLesson(lesson.lessonId ?? "");
    }

    await expect(readNext(goalId)).resolves.toMatchObject({
      nextKey: `lesson:${lessons[2]?.lessonId}`,
    });

    const { attempts, reps } = await readProgress(userId);

    expect({ attempts, played: reps.filter((count) => count > 0) }).toStrictEqual({
      attempts: 0,
      played: [],
    });
  });

  it("goes on past a practice it finishes with nothing heard, and leaves it to play later", async () => {
    const { goalId, userId } = await startLearner();
    await playLessons({ goalId, heard: [1, 1] });
    const { nextKey: practiceKey } = await readNext(goalId);
    const practice = await startNextSet({ goalId, kind: "practice" });
    const before = await readProgress(userId);

    const both = await Promise.all([finishSet(practice), finishSet(practice)]);
    const again = await finishSet(practice);

    for (const finished of [...both, again]) {
      expect(finished).toMatchObject({
        completion: { brainPower: 0, story: { beats: [{ kind: "block", lessonsDone: 2 }] } },
        status: "ready",
      });
    }

    await expect(readProgress(userId)).resolves.toStrictEqual(before);

    const items = await listPathLessons(goalId);
    const passed = items.find((item) => item.kind !== "lesson");
    const next = items.filter((item) => item.kind === "lesson")[2];

    expect(passed?.status).toBe("skipped");
    await expect(readNext(goalId)).resolves.toMatchObject({ nextKey: `lesson:${next?.lessonId}` });

    await startedStop({ goalId, stopKey: practiceKey ?? "" });

    const later = foundRow(
      await db.query.studySessionBlocks.findFirst({
        where: { kind: "practice", session: { goalId }, status: "active" },
      }),
    );

    const fields = await findPlaySet(later.id);
    const set = { blockId: later.id, sessionId: later.sessionId };

    await expect(finishSet({ ...set, played: playedAll(fields) })).resolves.toMatchObject({
      status: "ready",
    });

    const after = await readProgress(userId);

    expect(after.attempts).toBeGreaterThan(before.attempts);
  });

  it("puts a Review off to another day, with every part still due", async () => {
    const { goalId, userId } = await startLearner();
    await playLessons({ goalId, heard: [1, 0.2] });
    await passSet(goalId);
    tomorrow();
    await playLessons({ goalId, heard: [1] });
    const review = await startNextSet({ goalId, kind: "review" });
    const before = await readProgress(userId);

    await expect(finishSet(review)).resolves.toMatchObject({
      completion: { brainPower: 0, story: { beats: [{ kind: "week" }] } },
      status: "ready",
    });

    await expect(readProgress(userId)).resolves.toStrictEqual(before);
    await expect(readNext(goalId)).resolves.toMatchObject({ review: null });

    vi.setSystemTime(new Date(NOW.getTime() + 2 * MS_PER_DAY));
    await playLessons({ goalId, heard: [1] });

    const due = await startNextSet({ goalId, kind: "review" });

    expect(due.fields.parts.length).toBeGreaterThan(0);
  });
});

describe("what a device says it heard", () => {
  it("credits a stage's set once, sent twice at once and again later", async () => {
    const { goalId, userId } = await startLearner();
    await playLessons({ goalId, heard: [1, 1] });
    const practice = await startNextSet({ goalId, kind: "practice" });
    const before = await readProgress(userId);
    const send = () => finishSet({ ...practice, played: playedAll(practice.fields) });

    const both = await Promise.all([send(), send()]);
    const after = await readProgress(userId);

    expect(both.map(({ status }) => status)).toStrictEqual(["ready", "ready"]);
    expect(after.brainPower).toBeGreaterThan(before.brainPower);
    expect(after.attempts - before.attempts).toBe(practice.fields.parts.length);

    await expect(send()).resolves.toMatchObject({ status: "ready" });
    await expect(readProgress(userId)).resolves.toStrictEqual(after);
  });

  it("credits a lesson's set once, sent twice at once, and nothing for playing it again", async () => {
    const { userId } = await startLearner();
    const lesson = foundRow(await db.query.goals.findFirst({ where: { userId } }));
    const lessonId = lesson.openingLessonId ?? "";
    const { fields, stepId } = await findLessonSet(lessonId);
    const runId = await openLesson(lessonId);
    const played = playedAll(fields);

    await Promise.all([sendSet({ played, runId, stepId }), sendSet({ played, runId, stepId })]);
    const once = await readProgress(userId);

    expect(once.attempts).toBe(fields.parts.length);

    await sendSet({ played, retryRound: 0, runId, stepId });

    await expect(readProgress(userId)).resolves.toStrictEqual(once);
  });

  it("refuses a set with made-up, missing or repeated parts", async () => {
    const { goalId, userId } = await startLearner();
    await playLessons({ goalId, heard: [1, 1] });
    const practice = await startNextSet({ goalId, kind: "practice" });
    const before = await readProgress(userId);

    const whole = playedAll(practice.fields);
    const [first, ...rest] = whole.parts;
    const forged = first ? [{ ...first, key: "made-up/part" }, ...rest] : [];
    const repeated = first ? [first, ...whole.parts.slice(0, -1)] : [];

    for (const parts of [forged, rest, repeated]) {
      // oxlint-disable-next-line no-await-in-loop -- Each is refused before the next is sent.
      await expect(
        finishSet({ ...practice, played: { listened: true, parts } }),
      ).resolves.toStrictEqual({ status: "unanswered" });
    }

    await expect(readProgress(userId)).resolves.toStrictEqual(before);
  });

  it("finds no set of another learner's", async () => {
    const { goalId } = await startLearner();
    await playLessons({ goalId, heard: [1, 1] });
    const practice = await startNextSet({ goalId, kind: "practice" });

    await signInLearner();

    await expect(
      finishSet({ ...practice, played: playedAll(practice.fields) }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
