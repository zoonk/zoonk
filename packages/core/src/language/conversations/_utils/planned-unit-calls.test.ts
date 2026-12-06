import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { layOutPlanFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { RENTING_SCENARIO, languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../../_test-utils/mock-session";
import { loadSessionWeeklyConversation } from "../../../checkpoints/_utils/weekly-conversation";
import { completeLibraryLesson } from "../../../lesson-player/complete-library-lesson";
import { startLibraryLesson } from "../../../lesson-player/start-library-lesson";
import { isBalancedLanguageDue } from "../../../plans/_utils/balanced-language-due";
import { readPlanUnitCalls } from "../../../plans/_utils/plan-unit-call-view";
import { parsePlanGraph, parsePlanPhases } from "../../../plans/planner/plan-state";
import { proposeBalancedLanguageFocus } from "../../../plans/propose-balanced-language-focus";
import { buildCheckpointBlock } from "../../../sessions/_utils/planned-checkpoint-block";
import { readBlockPayload } from "../../../sessions/block-payload";
import { getStudySession } from "../../../sessions/get-study-session";
import { setStudyBlockSkipped } from "../../../sessions/set-study-block-skipped";
import { openLanguageCheckpointCall } from "../start-language-conversation";
import { findLanguageCheckpointBlock } from "./checkpoint-block";
import { loadPlannedUnitCalls } from "./planned-unit-calls";

async function setup({ level = "A1" }: { level?: "A1" | "A2" } = {}) {
  const { arriving, goal: original, plan, renting, user } = await languageGoalFixture();
  const now = new Date();
  const localDate = toUTCMidnight(now);
  const minutes = level === "A1" ? 1 : 2;

  const [goal, call] = await Promise.all([
    prisma.goal.update({
      data: {
        details: { languageFocus: "conversation", level, placementDeclined: true },
        timezone: "UTC",
      },
      where: { id: original.id },
    }),
    planItemFixture({
      chapterId: arriving.id,
      facts: {
        minutes,
        parts: { checkpoint: minutes, practice: 0, unwritten: 0, written: 0 },
        schemaVersion: 1,
        skillIds: [],
        unitCall: { minutes },
      },
      kind: "checkpoint",
      planId: plan.id,
      position: 50,
      scheduledFor: localDate,
    }),
    prisma.subscription.create({
      data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
    }),
    prisma.conversationScenario.create({
      data: {
        chapterId: arriving.id,
        content: RENTING_SCENARIO,
        level,
        model: "test",
        promptVersion: "test",
        runId: "test",
      },
    }),
  ]);

  const context = { goal, localDate, now, timeZone: "UTC", userId: user.id };

  const finish = (chapterId: string, daysAgo = 0) =>
    prisma.planItem.updateMany({
      data: { completedAt: new Date(now.getTime() - daysAgo * MS_PER_DAY), status: "done" },
      where: { chapterId, kind: "lesson", planId: plan.id },
    });

  const load = async () => {
    const items = await prisma.planItem.findMany({
      orderBy: { position: "asc" },
      where: { planId: plan.id },
    });

    const weekly = await loadSessionWeeklyConversation({
      goal,
      items,
      today: localDate,
      userId: user.id,
    });

    return loadPlannedUnitCalls({ context, items, weekly });
  };

  return { arriving, call, context, finish, load, plan, renting, user };
}

describe(loadPlannedUnitCalls, () => {
  it("holds an A1 call only after the actual lessons finish and freezes that unit in setup", async () => {
    const { arriving, call, context, finish, load, user } = await setup();
    const session = await studySessionFixture({ goalId: context.goal.id, userId: user.id });

    await expect(load()).resolves.toMatchObject({ unitCall: null });

    await finish(arriving.id);

    const { unitCall, weekly } = await load();

    expect(weekly).toBeNull();

    expect(unitCall).toMatchObject({
      call: true,
      kind: "weekly",
      minutes: 1,
      planItemId: call.id,
      unitCall: {
        chapterId: arriving.id,
        characterName: RENTING_SCENARIO.character.name,
        minutes: 1,
      },
    });

    const planned = buildCheckpointBlock(unitCall!);

    expect(planned.estimatedMinutes).toBe(1);

    const views = await readPlanUnitCalls({ goal: context.goal, items: [call], session: null });

    expect([...views.values()].map((view) => view.minutes)).toStrictEqual([1]);

    const block = await studySessionBlockFixture({ ...planned, sessionId: session.id });

    await expect(
      findLanguageCheckpointBlock({ blockId: block.id, userId: user.id }),
    ).resolves.toMatchObject({ status: "ready", unit: { chapterId: arriving.id } });

    mockSession(user.id);

    await expect(
      getStudySession({ input: { timeZone: "UTC" }, sessionId: session.id }),
    ).resolves.toMatchObject({
      session: {
        blocks: [
          {
            checkpoint: {
              call: true,
              unitCall: { chapterId: arriving.id, characterName: RENTING_SCENARIO.character.name },
            },
          },
        ],
      },
      status: "ready",
    });

    await expect(openLanguageCheckpointCall(block.id)).resolves.toMatchObject({
      intro: { character: RENTING_SCENARIO.character, kind: "practice", minutes: 1 },
      status: "notStarted",
    });

    await expect(
      prisma.studySessionBlock.findUnique({ where: { id: block.id } }),
    ).resolves.toMatchObject({ startedAt: null, status: "pending" });

    const old = readBlockPayload({
      payload: {
        checkpoint: {
          call: true,
          kind: "weekly",
          mock: false,
          passMark: 0,
          phase: null,
          timeLimitMinutes: null,
        },
      },
    });

    expect(old.checkpoint).toMatchObject({ call: true, kind: "weekly" });
    expect(old.checkpoint?.unitCall).toBeUndefined();

    await usageRecordsFixture({
      count: 1,
      createdAt: context.now,
      kind: "conversation",
      seconds: 1160,
      userId: user.id,
    });

    await expect(load()).resolves.toMatchObject({ unitCall: null });
  });

  it("holds the call once the lessons the plan keeps are done, whatever it leaves out", async () => {
    const { arriving, finish, load, plan } = await setup();

    const [kept, leftOut] = await prisma.planItem.findMany({
      orderBy: { position: "asc" },
      where: { chapterId: arriving.id, kind: "lesson", planId: plan.id },
    });

    await prisma.planItem.delete({ where: { id: leftOut!.id } });
    await finish(arriving.id);

    await expect(prisma.planItem.findUnique({ where: { id: kept!.id } })).resolves.toMatchObject({
      status: "done",
    });

    await expect(load()).resolves.toMatchObject({
      unitCall: { unitCall: { chapterId: arriving.id } },
    });
  });

  it.each(["pending", "active"] as const)(
    "adds the call next after the unit's last lesson is played elsewhere, keeping %s work",
    async (status) => {
      const { arriving, context, finish, plan, user } = await setup();

      const session = await studySessionFixture({
        goalId: context.goal.id,
        localDate: context.localDate,
        startedAt: context.now,
        status: "active",
        userId: user.id,
      });

      const kept = await Promise.all([
        studySessionBlockFixture({
          completedAt: context.now,
          estimatedMinutes: 1,
          position: 0,
          sessionId: session.id,
          startedAt: context.now,
          status: "completed",
        }),
        studySessionBlockFixture({
          estimatedMinutes: 1,
          kind: "practice",
          payload: { mistakeIds: [randomUUID()] },
          position: 1,
          sessionId: session.id,
          startedAt: status === "active" ? context.now : null,
          status,
        }),
        studySessionBlockFixture({
          estimatedMinutes: 1,
          kind: "practice",
          payload: { patternId: randomUUID() },
          position: 2,
          sessionId: session.id,
        }),
        studySessionBlockFixture({
          estimatedMinutes: 1,
          payload: { extra: true },
          position: 3,
          sessionId: session.id,
        }),
      ]);

      const lesson = await prisma.planItem.findFirstOrThrow({
        orderBy: { position: "desc" },
        where: { chapterId: arriving.id, kind: "lesson", planId: plan.id },
      });

      await finish(arriving.id);

      await Promise.all([
        prisma.planItem.update({
          data: { completedAt: null, status: "todo" },
          where: { id: lesson.id },
        }),
        prisma.lesson.update({
          data: { contentStatus: "completed", specStatus: "completed" },
          where: { id: lesson.lessonId! },
        }),
        libraryStepFixture({
          content: playableStepContent.summary,
          kind: "summary",
          lessonId: lesson.lessonId!,
          position: 0,
        }),
      ]);

      const saved = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });
      const graph = parsePlanGraph(saved.graph);

      await Promise.all([
        prisma.plan.update({
          data: {
            graph: {
              ...graph,
              phases: graph.phases.slice(0, 1),
              skills: graph.skills.map((skill) => ({ ...skill, phase: 0 })),
            },
            phases: parsePlanPhases(saved.phases).slice(0, 1),
          },
          where: { id: plan.id },
        }),
        prisma.planItem.deleteMany({ where: { kind: "boss", planId: plan.id } }),
      ]);

      await prisma.planItem.updateMany({ data: { phase: 0 }, where: { planId: plan.id } });
      await layOutPlanFixture(plan.id);

      mockSession(user.id);

      const opened = await startLibraryLesson({
        input: { timeZone: "UTC" },
        lessonId: lesson.lessonId!,
      });

      expect(opened.status).toBe("started");

      if (opened.status !== "started") {
        throw new Error("The library lesson did not open");
      }

      await expect(
        completeLibraryLesson({
          input: { runId: opened.run.runId, timeZone: "UTC" },
          lessonId: lesson.lessonId!,
        }),
      ).resolves.toMatchObject({ status: "completed" });

      const blocks = await prisma.studySessionBlock.findMany({
        orderBy: { position: "asc" },
        where: { sessionId: session.id },
      });

      const callIndex = status === "active" ? 2 : 1;

      expect(
        blocks.findIndex(
          (block) => readBlockPayload(block).checkpoint?.unitCall?.chapterId === arriving.id,
        ),
      ).toBe(callIndex);

      expect(
        blocks
          .filter((block) => kept.some((entry) => entry.id === block.id))
          .map((block) => block.id),
      ).toStrictEqual(kept.map((block) => block.id));

      expect(blocks.slice(0, callIndex)).toStrictEqual(kept.slice(0, callIndex));

      await prisma.studySessionBlock.delete({ where: { id: blocks[callIndex]!.id } });

      await expect(
        completeLibraryLesson({
          input: { runId: opened.run.runId, timeZone: "UTC" },
          lessonId: lesson.lessonId!,
        }),
      ).resolves.toMatchObject({ status: "completed" });

      const retried = await prisma.studySessionBlock.findMany({ where: { sessionId: session.id } });

      expect(
        retried.filter(
          (block) => readBlockPayload(block).checkpoint?.unitCall?.chapterId === arriving.id,
        ),
      ).toHaveLength(1);
    },
  );

  it("picks the most recently finished never-called unit for the weekly call", async () => {
    const { arriving, context, finish, load, plan, renting } = await setup({ level: "A2" });

    await Promise.all([
      finish(arriving.id, 20),
      finish(renting.id, 1),
      planItemFixture({
        facts: {
          minutes: 6,
          parts: { checkpoint: 6, practice: 0, unwritten: 0, written: 0 },
          schemaVersion: 1,
          skillIds: [],
          weeklyActivity: "conversation",
        },
        kind: "checkpoint",
        planId: plan.id,
        position: 51,
        scheduledFor: context.localDate,
      }),
    ]);

    await expect(load()).resolves.toMatchObject({
      weekly: { chapterId: renting.id, weeklyActivity: "conversation" },
    });
  });

  it("settles the occurrence on skip and owes the Balanced proposal after enough explicit skips", async () => {
    const { arriving, context, finish, load, plan, user } = await setup();
    const { goal, localDate, now } = context;
    await finish(arriving.id);
    const { unitCall } = await load();
    const current = await studySessionFixture({ goalId: goal.id, localDate, userId: user.id });

    const block = await studySessionBlockFixture({
      ...buildCheckpointBlock(unitCall!),
      sessionId: current.id,
    });

    await Promise.all(
      [15, 12, 8, 4].map(async (days, position) => {
        const createdAt = new Date(now.getTime() - days * MS_PER_DAY);

        const session = await studySessionFixture({
          goalId: goal.id,
          localDate: toUTCMidnight(createdAt),
          userId: user.id,
        });

        const chapterId = randomUUID();
        const checkpoint = { ...unitCall!, chapterId, unitCall: { chapterId, minutes: 1 } };
        const historical = buildCheckpointBlock(checkpoint);

        await studySessionBlockFixture({
          ...historical,
          createdAt,
          payload: {
            ...historical.payload,
            skippedAt: position > 0 && position < 3 ? createdAt.toISOString() : undefined,
          },
          sessionId: session.id,
          status: position > 0 && position < 3 ? "skipped" : "completed",
        });
      }),
    );

    mockSession(user.id);

    await expect(
      setStudyBlockSkipped({
        skipRevision: null,
        skipped: true,
        target: { blockId: block.id, kind: "block" },
        timeZone: "UTC",
      }),
    ).resolves.toMatchObject({ status: "applied" });

    await expect(load()).resolves.toMatchObject({ unitCall: null });

    await expect(
      prisma.followUp.count({
        where: { key: `balanced:${goal.id}`, kind: "refreshPlanSuggestion", userId: user.id },
      }),
    ).resolves.toBe(1);

    await proposeBalancedLanguageFocus({ goalId: goal.id, userId: user.id });

    const proposal = await prisma.planChange.findFirstOrThrow({
      where: { planId: plan.id, status: "proposed" },
    });

    expect(proposal.payload).toMatchObject({
      operations: [{ focus: "balanced", kind: "setLanguageFocus" }],
      source: "unitCallSkips",
    });

    await prisma.planChange.update({ data: { status: "declined" }, where: { id: proposal.id } });

    await expect(isBalancedLanguageDue({ db: prisma, goal, now })).resolves.toBe(false);
  });
});
