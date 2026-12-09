import { type TransactionClient, prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../../_test-utils/deferred-work";
import { analytics, session as sessionBoundary } from "../../_test-utils/test-boundaries";
import { seedPersonaCopy } from "../../seed/seed";
import { planLibraryFixture, unplannedGoalFixture } from "../_test-utils/plan-library";
import { parsePlanChangePayload } from "../_utils/plan-change-payload";
import { getPathQuote } from "../_utils/plan-change-quote";
import { changeGoalPlan } from "../change-goal-plan";
import { createGoalPath } from "../create-goal-plan";
import { getPathBasesAdvice } from "../get-bases-advice";
import { pathChangeInputSchema } from "../path-plan-contract";
import { pathChangeViewSchema } from "../plan-path-view-contract";
import { getSkillArea } from "../planner/graph-areas";
import { parsePlanGraph } from "../planner/plan-state";
import { recordTestOutChange } from "../record-test-out-change";
import { refreshGoalPath } from "../refresh-goal-path";
import { refreshGoalPlan } from "../refresh-goal-plan";
import { decidePathChange } from "./decide-path-change";
import { changeGoalPath, previewPathChange, proposePathChange } from "./edit-path";
import { getItemKey } from "./path-item";
import { readPathEditResult } from "./read-path-edit-result";

describe("path content changes", () => {
  it("previews lesson counts without a write, saves a content choice, and undoes it to a path", async () => {
    const flushDeferred = runDeferredWork();

    const { goalId, userId } = await seedPersonaCopy({
      copyKey: "edit-path",
      email: "edit-path@zoonk.test",
      persona: "stocks",
    });

    sessionBoundary.getSession.mockResolvedValue({ user: { id: userId } });

    const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId } });
    const graph = parsePlanGraph(plan.graph);
    const skill = graph.skills.at(-1);

    if (!skill) {
      throw new Error("The persona has no topic to adjust.");
    }

    const area = getSkillArea({ graph, skill });
    const input = { operations: [{ areas: [area], kind: "focusAreas" as const }] };

    const quote = await countDatabaseStatements(() => previewPathChange({ goalId, input }));

    expect(quote.writes).toBe(0);

    expect(quote.result).toMatchObject({
      preview: { effect: { lessonsAdded: 0, topics: [] } },
      status: "ready",
    });

    const changed = await changeGoalPath({ goalId, input });

    if (changed.status !== "applied") {
      throw new Error(`The path content edit answered ${changed.status}.`);
    }

    const read = await countDatabaseStatements(() =>
      readPathEditResult({ changeId: changed.changeId, goalId }),
    );

    expect(read.writes).toBe(0);

    expect(read.result).toMatchObject({
      change: { operations: input.operations, status: "applied" },
      status: "ready",
    });

    expect(read.result).toStrictEqual({ change: changed.change, status: "ready" });

    expect(
      pathChangeViewSchema.safeParse(read.result.status === "ready" && read.result.change).success,
    ).toBe(true);

    const other = await userFixture();
    sessionBoundary.getSession.mockResolvedValue({ user: { id: other.id } });

    await expect(readPathEditResult({ changeId: changed.changeId, goalId })).resolves.toStrictEqual(
      { status: "notFound" },
    );

    sessionBoundary.getSession.mockResolvedValue({ user: { id: userId } });

    const undo = await decidePathChange({
      changeId: changed.changeId,
      decision: { status: "undone" },
      goalId,
    });

    expect(undo).toMatchObject({ change: { status: "undone" }, status: "updated" });

    const refresh = await countDatabaseStatements(() =>
      refreshGoalPlan({ goalId, mode: "forced" }),
    );

    expect(refresh.result).toStrictEqual({ status: "unchanged" });
    expect(refresh.writes).toBe(0);

    const restored = await prisma.plan.findUniqueOrThrow({
      include: { items: true },
      where: { goalId },
    });

    expect(restored.inputsKey).toMatch(/^path:/u);
    expect(restored.settings).toMatchObject({ focusAreas: [] });
    expect(restored.items.every((item) => item.scheduledFor === null)).toBe(true);

    await flushDeferred();

    expect(analytics.trackServerEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        distinctId: userId,
        name: "Plan Edited",
        properties: { change_kind: "focusAreas" },
      }),
    );

    expect(analytics.trackServerEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        distinctId: userId,
        name: "Plan Edited",
        properties: { change_kind: expect.stringMatching(/^today:undo:/u) },
      }),
    );

    await expect(
      changeGoalPath({
        goalId,
        input: { operations: [{ kind: "setTargetDate", targetDate: "2030-01-01" }] },
      }),
    ).resolves.toStrictEqual({ error: "retiredOperation", status: "invalid" });
  });

  it("undoes the content choice in an applied calendar edit", async () => {
    const { goalId, userId } = await seedPersonaCopy({
      copyKey: "old-edit",
      email: "old-edit@zoonk.test",
      persona: "stocks",
    });

    sessionBoundary.getSession.mockResolvedValue({ user: { id: userId } });

    const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId } });
    const graph = parsePlanGraph(plan.graph);
    const skill = graph.skills.at(-1)!;
    const area = getSkillArea({ graph, skill });

    const change = await changeGoalPlan({
      goalId,
      input: {
        operations: [
          { areas: [area], kind: "focusAreas" },
          { kind: "setDailyMinutes", minutes: 25 },
        ],
      },
      trackAnalytics: false,
    });

    if (change.status !== "applied" || !change.change?.canUndo) {
      throw new Error("The dated edit must have a restorable snapshot.");
    }

    await expect(prisma.plan.findUnique({ where: { goalId } })).resolves.toMatchObject({
      settings: { focusAreas: [area] },
    });

    await expect(refreshGoalPath({ goalId })).resolves.toStrictEqual({ status: "refreshed" });

    await expect(
      decidePathChange({ changeId: change.change.id, decision: { status: "undone" }, goalId }),
    ).resolves.toMatchObject({ change: { status: "undone" }, status: "updated" });

    await expect(
      prisma.plan.findUnique({ include: { items: true }, where: { goalId } }),
    ).resolves.toMatchObject({
      inputsKey: expect.stringMatching(/^path:/u),
      items: expect.not.arrayContaining([
        expect.objectContaining({ scheduledFor: expect.any(Date) }),
      ]),
      settings: { focusAreas: [] },
    });

    await expect(prisma.goal.findUnique({ where: { id: goalId } })).resolves.toMatchObject({
      dailyMinutes: 25,
    });
  });

  it("starts with essential bases even for a dated goal and tracks the path's creation once", async () => {
    const [user, library] = await Promise.all([
      userFixture(),
      planLibraryFixture({ skills: [{ area: "Alpha", lessons: 2, size: 2 }] }),
    ]);

    const { goal } = await unplannedGoalFixture({ kind: "exam", userId: user.id });

    await prisma.goal.update({
      data: { targetDate: new Date("2027-03-01") },
      where: { id: goal.id },
    });

    sessionBoundary.getSession.mockResolvedValue({ user: { id: user.id } });

    const input = { goalId: goal.id, graph: library.graph, platform: "web" as const };

    await expect(createGoalPath(input)).resolves.toMatchObject({ status: "created" });

    await createGoalPath(input);

    const { writes, result } = await countDatabaseStatements(() => getPathBasesAdvice(goal.id));

    expect(writes).toBe(0);

    expect(result).toStrictEqual({
      advice: { ready: true, recommended: "essential" },
      status: "ready",
    });

    const events = analytics.trackServerEvent.mock.calls.filter(
      ([event]) => event.name === "Plan Created" && event.properties.goal_id === goal.id,
    );

    expect(events).toHaveLength(1);
    expect(events[0]?.[0].properties).toMatchObject({ lessons: 2 });
  });

  it("rejects dated operations in the path edit input", () => {
    expect(
      pathChangeInputSchema.safeParse({ operations: [{ kind: "setDailyMinutes", minutes: 20 }] })
        .success,
    ).toBe(false);

    expect(
      pathChangeInputSchema.safeParse({ operations: [{ kind: "setTargetDate", targetDate: null }] })
        .success,
    ).toBe(false);
  });

  it("reprices a proposal with the current lesson and topic counts before applying it", async () => {
    const [user, library] = await Promise.all([
      userFixture(),
      planLibraryFixture({
        skills: [
          { area: "Alpha", lessons: 0, size: 3 },
          { area: "Beta", lessons: 0, size: 2 },
        ],
      }),
    ]);

    const { goal, plan } = await unplannedGoalFixture({
      kind: "learn",
      settings: { fullCourse: true },
      userId: user.id,
    });

    const goalId = goal.id;
    sessionBoundary.getSession.mockResolvedValue({ user: { id: user.id } });
    await createGoalPath({ goalId, graph: library.graph });

    const proposal = await proposePathChange({
      goalId,
      operations: [{ areas: ["Beta"], kind: "skipAreas" }],
      reason: "",
      source: "tutor",
    });

    if (proposal.status !== "proposed") {
      throw new Error(`The path content proposal answered ${proposal.status}.`);
    }

    const stored = await prisma.planChange.findUniqueOrThrow({ where: { id: proposal.changeId } });
    const original = parsePlanChangePayload(stored.payload).pathEffect;

    expect(original).toStrictEqual({
      lessonsAdded: 0,
      lessonsRemoved: 2,
      topics: [library.skills[1]!.name],
    });

    await prisma.plan.update({
      data: {
        graph: {
          ...library.graph,
          skills: library.graph.skills.map((skill) =>
            skill.area === "Beta" ? { ...skill, lessons: 4 } : skill,
          ),
        },
        inputVersion: { increment: 1 },
      },
      where: { id: plan.id },
    });

    await expect(refreshGoalPath({ goalId })).resolves.toStrictEqual({ status: "refreshed" });

    const repriced = await decidePathChange({
      changeId: proposal.changeId,
      decision: { quote: getPathQuote(original), status: "applied" },
      goalId,
    });

    expect(repriced).toMatchObject({
      change: {
        effect: { lessonsAdded: 0, lessonsRemoved: 4, topics: [library.skills[1]!.name] },
        status: "proposed",
      },
      status: "updated",
    });

    if (repriced.status !== "updated") {
      throw new Error(`The repriced proposal answered ${repriced.status}.`);
    }

    await expect(prisma.plan.findUnique({ where: { goalId } })).resolves.toMatchObject({
      settings: { skippedAreas: [] },
    });

    expect(repriced.change.quote).not.toBe(getPathQuote(original));

    await expect(
      decidePathChange({
        changeId: proposal.changeId,
        decision: { quote: repriced.change.quote, status: "applied" },
        goalId,
      }),
    ).resolves.toMatchObject({ change: { status: "applied" }, status: "updated" });

    await expect(
      decidePathChange({ changeId: proposal.changeId, decision: { status: "undone" }, goalId }),
    ).resolves.toMatchObject({ change: { status: "proposed" }, status: "updated" });
  });

  it("returns a tested-out lesson to its place in an open set when undo restores it", async () => {
    const { goalId, userId } = await seedPersonaCopy({
      copyKey: "undo-open-set",
      email: "undo-open-set@zoonk.test",
      persona: "stocks",
    });

    sessionBoundary.getSession.mockResolvedValue({ user: { id: userId } });
    await refreshGoalPath({ goalId });

    const [lesson, nextLesson] = await prisma.planItem.findMany({
      orderBy: { position: "asc" },
      take: 2,
      where: { kind: "lesson", lessonId: { not: null }, plan: { goalId }, status: "todo" },
    });

    if (!lesson || !nextLesson) {
      throw new Error("Expected two remaining lessons");
    }

    const lessonId = lesson.lessonId!;
    const key = getItemKey({ ...lesson, kind: "lesson" });
    const nextKey = getItemKey({ ...nextLesson, kind: "lesson" });

    const set = await prisma.goalSet.create({
      data: {
        goalId,
        number: 1,
        phase: lesson.phase,
        stops: {
          create: [
            { key, kind: "lesson", lessonId, planItemId: lesson.id, position: 0 },
            {
              key: nextKey,
              kind: "lesson",
              lessonId: nextLesson.lessonId,
              planItemId: nextLesson.id,
              position: 1,
            },
          ],
        },
      },
    });

    const sync = vi.fn(
      async (
        tx: TransactionClient,
        input: { lessons: readonly { key: string; status: "known" | "skipped" | "todo" }[] },
      ) => {
        const [state] = input.lessons;

        if (state) {
          await tx.goalSetStop.update({
            data: { status: state.status },
            where: { setKey: { key: state.key, setId: set.id } },
          });
        }
      },
    );

    const now = new Date();

    await prisma.$transaction(async (tx) => {
      await tx.planItem.update({
        data: { completedAt: now, status: "testedOut" },
        where: { id: lesson.id },
      });

      await recordTestOutChange({
        goalId,
        itemIds: [lesson.id],
        now,
        onLessonStates: sync,
        receipt: "chapter/placement-receipt",
        timeZone: "UTC",
        tx,
        userId,
      });
    });

    expect(sync).toHaveBeenCalledWith(expect.anything(), {
      goalId,
      lessons: expect.arrayContaining([{ key, lessonId, status: "known" }]),
    });

    const change = await prisma.planChange.findFirstOrThrow({
      where: { kind: "testedOut", planId: lesson.planId },
    });

    await expect(refreshGoalPath({ goalId })).resolves.toStrictEqual({ status: "refreshed" });

    await expect(readPathEditResult({ changeId: change.id, goalId })).resolves.toMatchObject({
      change: { canUndo: true },
      status: "ready",
    });

    await expect(
      decidePathChange({ changeId: change.id, decision: { status: "undone" }, goalId }),
    ).resolves.toMatchObject({ change: { status: "undone" }, status: "updated" });

    await expect(
      prisma.goalSet.findUnique({ include: { stops: true }, where: { id: set.id } }),
    ).resolves.toMatchObject({
      finishedAt: null,
      stops: expect.arrayContaining([
        expect.objectContaining({ key, planItemId: lesson.id, position: 0, status: "todo" }),
      ]),
    });

    await expect(prisma.planItem.findUnique({ where: { id: lesson.id } })).resolves.toMatchObject({
      position: lesson.position,
      status: "todo",
    });
  });
});
