import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { readyChallenge } from "../checkpoints/_test-utils/ready-challenge";
import { getCheckpoint } from "../checkpoints/get-checkpoint";
import { loadMilestoneCounts } from "../milestones/award-milestones";
import { changeGoalPath } from "../plans/change-goal-plan";
import { dueSkillFixture, skillQuestionsFixture } from "../sessions/_test-utils/session-goal";
import { readBlockPayload } from "../sessions/block-payload";
import { BRAIN_POWER_BONUS } from "../sessions/brain-power";
import { PATH_NOW, PATH_ZONE, pathGoalFixture, pick, settleItems } from "./_test-utils/path-goal";
import { playBlock, playLesson, readNext, skippedStop, startedStop } from "./_test-utils/play-stop";
import { requestAheadQuestionsFor } from "./ahead-questions";
import { startStop } from "./start-stop";

async function reachedFight() {
  const fixture = await pathGoalFixture({
    chapters: [
      { lessons: 9, title: "How shares work" },
      { lessons: 9, title: "Living on dividends" },
    ],
  });

  const fight = pick(
    fixture.items.filter(({ kind }) => kind === "boss"),
    0,
  );

  await settleItems({
    ids: fixture.items.filter((item) => item.position < fight.position).map(({ id }) => id),
  });

  return { ...fixture, fight, stopKey: `boss:${fight.stageId}` };
}

async function play({
  goalId,
  right,
  stopKey,
}: {
  goalId: string;
  right: boolean;
  stopKey: string;
}) {
  const { opening, stop } = await startedStop({ goalId, stopKey });

  if (opening.kind !== "challenge") {
    throw new Error(`Expected his intro, got ${opening.kind}`);
  }

  const { completion } = await playBlock({
    blockId: opening.blockId,
    right,
    sessionId: opening.sessionId,
  });

  const block = foundRow(
    await db.query.studySessionBlocks.findFirst({ where: { id: opening.blockId } }),
  );

  return { block, completion, payload: readBlockPayload(block), stop };
}

/** A one-stage plan is over once its fight is lost, so this starts the fight by its key alone. */
async function readStartedFight({ goalId, stopKey }: { goalId: string; stopKey: string }) {
  const started = await startStop({ goalId, stopKey, timeZone: PATH_ZONE });
  const opening = started.status === "started" ? started.opening : null;

  // A fight opens on the Trickster's intro, which names the block it starts.
  const read = await getCheckpoint(
    opening?.kind === "challenge" || opening?.kind === "checkpoint" ? (opening.blockId ?? "") : "",
  );

  return read.status === "ready" ? read.checkpoint : null;
}

function readStatus(id: string) {
  return db.query.planItems.findFirst({ columns: { status: true }, where: { id } }).then(foundRow);
}

async function emptyBank(skills: readonly { id: string }[]) {
  await db
    .delete(tables.items)
    .where(matching.items({ skillId: { in: skills.map(({ id }) => id) } }));
}

describe("a fight", () => {
  it("is the goal's last, as its intro says, once every stage past it is skipped", async () => {
    freezeClock(PATH_NOW);
    const { fight, goal, items, stopKey } = await reachedFight();

    const past = items.filter(
      ({ kind, position }) => kind === "lesson" && position > fight.position,
    );

    for (const { lessonId } of past) {
      // oxlint-disable-next-line no-await-in-loop -- One skip at a time, as a learner taps them.
      await skippedStop({ goalId: goal.id, stopKey: `lesson:${lessonId}` });
    }

    const { kind } = await readyChallenge(fight.id);
    const { payload } = await play({ goalId: goal.id, right: true, stopKey });

    expect(past.length).toBeGreaterThan(0);
    expect([kind, payload.checkpoint?.kind]).toStrictEqual(["finalBoss", "finalBoss"]);
    await expect(loadMilestoneCounts(goal.userId)).resolves.toMatchObject({ finalStages: 1 });
  });

  it("asks seven questions on what the three stages before it taught, and ends them when it's won", async () => {
    freezeClock(PATH_NOW);
    const { fight, goal, skills, stopKey } = await reachedFight();
    const { completion, payload, stop } = await play({ goalId: goal.id, right: true, stopKey });
    const taught = new Set(skills.slice(0, 9).map(({ id }) => id));

    expect(stop).toMatchObject({ closes: "stage", kind: "trickster", questions: 7 });
    expect(payload.checkpoint).toMatchObject({ kind: "boss", passMark: 5, rematch: false });
    expect(payload.itemIds).toHaveLength(7);
    expect(payload.skillIds.every((id) => taught.has(id))).toBe(true);
    expect(payload.skillIds).toContain(skills[0]?.id);

    const [won] = completion.story?.beats ?? [];

    expect(won).toMatchObject({
      completes: {
        lessonsDone: 9,
        next: { lessons: 3, number: 4, title: "Living on dividends" },
        number: 3,
      },
      kind: "duelOutcome",
      outcome: "won",
    });

    expect(won).toHaveProperty("brainPower", expect.any(Number));

    expect(won && "brainPower" in won ? won.brainPower : 0).toBeGreaterThanOrEqual(
      BRAIN_POWER_BONUS.stageFight,
    );

    expect(completion.story?.beats.map(({ kind }) => kind)).not.toContain("block");
    await expect(readStatus(fight.id)).resolves.toStrictEqual({ status: "done" });
    await expect(readNext(goal.id)).resolves.toMatchObject({ stage: { number: 4 } });
  });

  it("asks about every topic an exam's learner just opened, however much of each is left", async () => {
    const { goal, items } = await pathGoalFixture({
      chapters: ["Public acts", "Bidding", "Interest", "Ratios"].map((title) => ({
        area: title,
        lessons: 10,
        title,
      })),
      goal: { kind: "exam" },
    });

    const fight = pick(
      items.filter(({ kind }) => kind === "boss"),
      0,
    );

    const before = items.filter((item) => item.position < fight.position);
    await settleItems({ ids: before.map(({ id }) => id) });

    const { payload } = await play({
      goalId: goal.id,
      right: true,
      stopKey: `boss:${fight.stageId}`,
    });

    expect(new Set(payload.skillIds)).toStrictEqual(new Set(before.map(({ skillId }) => skillId)));
    expect(new Set(payload.skillIds).size).toBe(4);
  });

  it("goes on after a loss, stays open to win and pays its win once", async () => {
    freezeClock(PATH_NOW);
    const { fight, goal, stopKey } = await reachedFight();
    const lost = await play({ goalId: goal.id, right: false, stopKey });

    expect(lost.completion.story?.beats[0]).toMatchObject({
      completes: null,
      kind: "duelOutcome",
      outcome: "lost",
    });

    await expect(readStatus(fight.id)).resolves.toStrictEqual({ status: "skipped" });
    await expect(readNext(goal.id)).resolves.toMatchObject({ stage: { number: 4 } });

    const won = await play({ goalId: goal.id, right: true, stopKey });

    expect(won.payload.checkpoint).toMatchObject({ rematch: true });

    expect(won.completion.story?.beats[0]).toMatchObject({
      completes: { lessonsDone: 9, next: { number: 4 }, number: 3 },
      outcome: "won",
    });

    expect(won.block.brainPower).toBeGreaterThanOrEqual(BRAIN_POWER_BONUS.stageFight);
    await expect(readStatus(fight.id)).resolves.toStrictEqual({ status: "done" });

    await expect(
      startStop({ goalId: goal.id, stopKey, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ status: "changed" });
  });

  it("counts only its own answers, not the ones in the fight a rematch follows", async () => {
    freezeClock(PATH_NOW);
    const { goal, stopKey } = await reachedFight();
    const first = await readStartedFight({ goalId: goal.id, stopKey });

    expect(first).toMatchObject({ answeredQuestions: [], rematch: false });

    await playBlock({
      blockId: first?.blockId ?? "",
      right: false,
      sessionId: first?.sessionId ?? "",
    });

    const rematch = await readStartedFight({ goalId: goal.id, stopKey });

    expect(rematch).toMatchObject({ answeredQuestions: [], rematch: true });
    expect(rematch?.questions.every(({ answered }) => answered === null)).toBe(true);
  });

  it("can be put off and won early, before the lessons it asks about are over", async () => {
    freezeClock(PATH_NOW);
    const { goal, items } = await pathGoalFixture();
    const fight = pick(items, items.length - 1);
    const stopKey = `boss:${fight.stageId}`;

    await expect(skippedStop({ goalId: goal.id, stopKey })).resolves.toMatchObject({
      next: { stage: { end: null, number: 1 }, status: "study" },
    });

    const early = await play({ goalId: goal.id, right: true, stopKey });

    expect(early.completion.story?.beats[0]).toMatchObject({ completes: null, outcome: "won" });

    await expect(readStatus(fight.id)).resolves.toStrictEqual({ status: "done" });
    await expect(readNext(goal.id)).resolves.toMatchObject({ stage: { lessonsDone: 0 } });
  });

  it("stays won when the subject its stage ended with leaves the plan", async () => {
    freezeClock(PATH_NOW);

    const { goal, items } = await pathGoalFixture({
      chapters: ["History", "Law", "Ethics"].map((title) => ({ area: title, lessons: 3, title })),
      goal: { kind: "exam" },
    });

    const fight = pick(items, items.length - 1);

    await play({ goalId: goal.id, right: true, stopKey: `boss:${fight.stageId}` });

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: { operations: [{ areas: ["Ethics"], kind: "skipAreas" }] },
      }),
    ).resolves.toMatchObject({ status: "applied" });

    await expect(readStatus(fight.id)).resolves.toStrictEqual({ status: "done" });
  });

  it("opens an attempt under way by its block, whichever device started it", async () => {
    freezeClock(PATH_NOW);
    const { goal, stopKey } = await reachedFight();
    const start = () => startedStop({ goalId: goal.id, stopKey });
    const [first, second] = await Promise.all([start(), start()]);

    expect(first.opening).toStrictEqual(second.opening);
    await expect(start()).resolves.toMatchObject({ opening: first.opening });
  });
});

describe(requestAheadQuestionsFor, () => {
  it("asks once for the questions the coming fight is short of, before the learner reaches it", async () => {
    freezeClock(PATH_NOW);
    const { fight, goal, skills } = await reachedFight();
    const ask = () => requestAheadQuestionsFor({ goalId: goal.id, userId: goal.userId });

    await expect(ask()).resolves.toStrictEqual({ status: "ready" });

    await emptyBank(skills);

    const first = await ask();

    expect(first).toMatchObject({
      challenges: expect.arrayContaining([
        expect.objectContaining({ later: false, planItemId: fight.id }),
      ]),
      status: "start",
    });

    const asked =
      first.status === "start"
        ? first.challenges.flatMap(({ writes }) => writes.flatMap((write) => write.skillIds))
        : [];

    expect(asked).toHaveLength(new Set(asked).size);

    await expect(ask()).resolves.toStrictEqual(first);
  });

  it("asks for the ten questions tomorrow's Review is short of, and for others once those were asked", async () => {
    freezeClock(PATH_NOW);
    const { chapters, goal, skills } = await pathGoalFixture();
    const ask = () => requestAheadQuestionsFor({ goalId: goal.id, userId: goal.userId });
    const studied = pick(skills, 0);

    await emptyBank(skills);
    const { lesson, steps } = pick(pick(chapters, 0).rows, 0);
    await startedStop({ goalId: goal.id, stopKey: `lesson:${lesson.id}` });
    await playLesson({ lessonId: lesson.id, steps });

    // The learner may leave after one lesson, so its finish asks for the writing.
    await expect(
      db.$count(
        tables.followUps,
        matching.followUps({ kind: "prepareGoalLessons", userId: goal.userId }),
      ),
    ).resolves.toBe(1);

    const [first, second] = await skillQuestionsFixture(studied.id, 2);

    // A Review on a course never asks a select-all, so it doesn't count.
    await itemFixture({ content: { ...choiceItemContent(), select: "all" }, skillId: studied.id });

    await expect(ask()).resolves.toMatchObject({
      challenges: [
        { later: true, writes: [{ questionsPerSkill: 10, skillIds: [studied.id], target: 12 }] },
      ],
      status: "start",
    });

    await skillQuestionsFixture(studied.id, 8);

    await expect(ask()).resolves.toStrictEqual({ status: "ready" });

    // Today's Review asked two of them.
    await Promise.all(
      [first, second].map((item) =>
        attemptFixture({
          answeredAt: PATH_NOW,
          itemId: item?.id,
          skillId: studied.id,
          userId: goal.userId,
        }),
      ),
    );

    await expect(ask()).resolves.toMatchObject({
      challenges: [
        { later: true, writes: [{ questionsPerSkill: 4, skillIds: [studied.id], target: 14 }] },
      ],
      status: "start",
    });
  });

  it("counts for an exam only its own questions a learner reads at a glance", async () => {
    freezeClock(PATH_NOW);
    const { id: examBlueprintId } = await examBlueprintFixture();

    const { goal, items, skills } = await pathGoalFixture({
      goal: { details: { level: "none", placementDeclined: true }, examBlueprintId, kind: "exam" },
    });

    const studied = pick(skills, 0);
    const taught = foundRow(items.find(({ skillId }) => skillId === studied.id));

    await settleItems({ ids: [taught.id] });
    await emptyBank(skills);
    await dueSkillFixture({ skillId: studied.id, userId: goal.userId });
    await skillQuestionsFixture(studied.id);

    const own = (content: ReturnType<typeof choiceItemContent>) =>
      itemFixture({ content, examBlueprintId, skillId: studied.id });

    await Promise.all([
      own(choiceItemContent()),
      own({ ...choiceItemContent(), question: "A long case. ".repeat(60) }),
    ]);

    await expect(
      requestAheadQuestionsFor({ goalId: goal.id, userId: goal.userId }),
    ).resolves.toMatchObject({
      challenges: [{ writes: [{ questionsPerSkill: 11, skillIds: [studied.id] }] }],
    });
  });

  it("counts no question on a claim as supply, and never replaces the lessons already asked for", async () => {
    freezeClock(PATH_NOW);
    const { chapters, goal, plan, skills } = await pathGoalFixture();
    const [studied, claimed] = [pick(skills, 0), pick(skills, 8)];
    const { lesson, steps } = pick(pick(chapters, 0).rows, 0);
    const lessonsAskedAt = PATH_NOW.getTime();

    await emptyBank(skills);

    await Promise.all([
      skillQuestionsFixture(claimed.id),
      dueSkillFixture({ skillId: claimed.id, userId: goal.userId }),
      db
        .update(tables.plans)
        .set({ settings: { baseChoices: [{ choice: "skip", skillId: claimed.id }] } })
        .where(eq(tables.plans.id, plan.id)),
    ]);

    await startedStop({ goalId: goal.id, stopKey: `lesson:${lesson.id}` });

    const owed = () =>
      db.query.followUps
        .findFirst({ where: { kind: "prepareGoalLessons", userId: goal.userId } })
        .then(foundRow);

    const { id, revision } = await owed();

    await db
      .update(tables.followUps)
      .set({ input: { goalId: goal.id, lessonsAskedAt } })
      .where(eq(tables.followUps.id, id));

    await playLesson({ lessonId: lesson.id, steps });

    // A run that read the goal before the finish can't end this ask, whose revision moved on.
    const after = await owed();

    expect(after.input).toStrictEqual({ goalId: goal.id, lessonsAskedAt });
    expect(after.revision).toBeGreaterThan(revision);

    await expect(
      requestAheadQuestionsFor({ goalId: goal.id, userId: goal.userId }),
    ).resolves.toMatchObject({
      challenges: [{ writes: [{ questionsPerSkill: 12, skillIds: [studied.id] }] }],
      status: "start",
    });
  });
});
