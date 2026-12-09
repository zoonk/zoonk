import { type TransactionClient, prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it, vi } from "vitest";
import { session as sessionBoundary } from "../../_test-utils/test-boundaries";
import { seedPersonaCopy } from "../../seed/seed";
import { planLibraryFixture, unplannedGoalFixture } from "../_test-utils/plan-library";
import { parsePlanChangePayload } from "../_utils/plan-change-payload";
import { changeGoalPlan } from "../change-goal-plan";
import { createGoalPath } from "../create-goal-plan";
import { getSkillArea } from "../planner/graph-areas";
import { parsePlanGraph } from "../planner/plan-state";
import { recordTestOutChange } from "../record-test-out-change";
import { refreshGoalPath } from "../refresh-goal-path";
import { decidePathChange } from "./decide-path-change";
import { changeGoalPath, previewPathChange, proposePathChange } from "./edit-path";
import { getPathQuote } from "./path-change-view";
import { getItemKey } from "./path-item";

describe("path content changes", () => {
  it("previews lesson counts without a write, saves a content choice, and undoes it to a path", async () => {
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

    const undo = await decidePathChange({
      changeId: changed.changeId,
      decision: { status: "undone" },
      goalId,
    });

    expect(undo).toMatchObject({ change: { status: "undone" }, status: "updated" });

    const restored = await prisma.plan.findUniqueOrThrow({
      include: { items: true },
      where: { goalId },
    });

    expect(restored.inputsKey).toMatch(/^path:/u);
    expect(restored.settings).toMatchObject({ focusAreas: [] });
    expect(restored.items.every((item) => item.scheduledFor === null)).toBe(true);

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

    const lesson = await prisma.planItem.findFirstOrThrow({
      orderBy: { position: "asc" },
      where: { kind: "lesson", lessonId: { not: null }, plan: { goalId }, status: "todo" },
    });

    const lessonId = lesson.lessonId!;
    const key = getItemKey({ ...lesson, kind: "lesson" });

    const set = await prisma.goalSet.create({
      data: {
        goalId,
        number: 1,
        phase: lesson.phase,
        stops: { create: { key, kind: "lesson", lessonId, planItemId: lesson.id, position: 0 } },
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
      lessons: [{ key, lessonId, status: "known" }],
    });

    const change = await prisma.planChange.findFirstOrThrow({
      where: { kind: "testedOut", planId: lesson.planId },
    });

    await expect(
      decidePathChange({
        changeId: change.id,
        decision: { status: "undone" },
        goalId,
        onLessonStates: sync,
      }),
    ).resolves.toMatchObject({ change: { status: "undone" }, status: "updated" });

    expect(sync).toHaveBeenLastCalledWith(expect.anything(), {
      goalId,
      lessons: [{ key, lessonId, status: "todo" }],
    });

    await expect(
      prisma.goalSet.findUnique({ include: { stops: true }, where: { id: set.id } }),
    ).resolves.toMatchObject({
      finishedAt: null,
      stops: [{ key, planItemId: lesson.id, position: 0, status: "todo" }],
    });

    await expect(prisma.planItem.findUnique({ where: { id: lesson.id } })).resolves.toMatchObject({
      position: lesson.position,
      status: "todo",
    });
  });
});
