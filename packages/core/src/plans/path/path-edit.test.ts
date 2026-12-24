import { and, found, prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { revalidateTag } from "next/cache";
import { describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../../_test-utils/deferred-work";
import { analytics, session as sessionBoundary } from "../../_test-utils/test-boundaries";
import { getGoalsCacheTag } from "../../cache/tags";
import { seedPathPersonaCopy } from "../../seed/seed";
import { planLibraryFixture, unplannedGoalFixture } from "../_test-utils/plan-library";
import { readPathEditResult } from "../_test-utils/read-path-edit-result";
import { parsePlanChangePayload } from "../_utils/plan-change-payload";
import { getPathQuote } from "../_utils/plan-change-quote";
import { changeGoalPath } from "../change-goal-plan";
import { createGoalPath } from "../create-goal-plan";
import { getPathBasesAdvice } from "../get-bases-advice";
import { pathChangeInputSchema } from "../path-plan-contract";
import { getSkillArea } from "../path/graph-areas";
import { parsePlanGraph } from "../path/plan-state";
import { pathChangeViewSchema } from "../plan-path-view-contract";
import { recordTestOutChange } from "../record-test-out-change";
import { refreshGoalPath } from "../refresh-goal-path";
import { decidePathChange } from "./decide-path-change";
import { previewPathChange, proposePathChange } from "./edit-path";

describe("path content changes", () => {
  it("previews lesson counts without a write, saves a content choice, and undoes it to a path", async () => {
    const flushDeferred = runDeferredWork();

    const { goalId, userId } = await seedPathPersonaCopy({
      copyKey: "edit-path",
      email: "edit-path@zoonk.test",
      persona: "stocks",
    });

    sessionBoundary.getSession.mockResolvedValue({ user: { id: userId } });

    const plan = await prisma.orm.public.Plan.where({ goalId }).firstOrThrow();
    const graph = parsePlanGraph(plan.graph);
    const skill = graph.skills.at(-1);

    if (!skill) {
      throw new Error("The persona has no topic to adjust.");
    }

    const area = getSkillArea(skill);
    const input = { operations: [{ areas: [area], kind: "reduceAreas" as const }] };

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

    const refresh = await countDatabaseStatements(() => refreshGoalPath({ goalId }));

    expect(refresh.result).toStrictEqual({ status: "unchanged" });
    expect(refresh.writes).toBe(0);

    const restored = await prisma.orm.public.Plan.where({ goalId }).include("items").firstOrThrow();

    expect(restored.inputsKey).toMatch(/^stages:/u);
    expect(restored.settings).toMatchObject({ reducedAreas: [] });

    await flushDeferred();

    expect(analytics.trackServerEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        distinctId: userId,
        name: "Plan Edited",
        properties: { change_kind: "reduceAreas" },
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

  it("starts with essential bases even for a dated goal and tracks the path's creation once", async () => {
    const [user, library] = await Promise.all([
      userFixture(),
      planLibraryFixture({ skills: [{ area: "Alpha", lessons: 2, size: 2 }] }),
    ]);

    const { goal } = await unplannedGoalFixture({ kind: "exam", userId: user.id });

    await found(
      prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
        targetDate: new Date("2027-03-01"),
      }),
    );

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

  it("refuses a focus on a subject the plan no longer has and expires the reads that offered it", async () => {
    const { goalId, userId } = await seedPathPersonaCopy({
      copyKey: "refused-focus",
      email: "refused-focus@zoonk.test",
      persona: "stocks",
    });

    sessionBoundary.getSession.mockResolvedValue({ user: { id: userId } });
    vi.mocked(revalidateTag).mockClear();

    const before = await prisma.orm.public.Plan.where({ goalId }).firstOrThrow();

    await expect(
      changeGoalPath({
        goalId,
        input: { operations: [{ areas: ["A subject renamed since"], kind: "focusAreas" }] },
      }),
    ).resolves.toStrictEqual({ error: "unknownArea", status: "invalid" });

    expect(revalidateTag).toHaveBeenCalledWith(getGoalsCacheTag(userId), { expire: 0 });

    await expect(prisma.orm.public.Plan.where({ goalId }).firstOrThrow()).resolves.toMatchObject({
      settings: before.settings,
      version: before.version,
    });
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

    const stored = await prisma.orm.public.PlanChange.where({
      id: proposal.changeId,
    }).firstOrThrow();

    const original = parsePlanChangePayload(stored.payload).pathEffect;

    expect(original).toStrictEqual({
      lessonsAdded: 0,
      lessonsRemoved: 2,
      topics: [library.skills[1]!.name],
    });

    await found(
      prisma.orm.public.Plan.where({ id: plan.id }).updateAll((current, { fns }) => ({
        graph: {
          ...library.graph,
          skills: library.graph.skills.map((skill) =>
            skill.area === "Beta" ? { ...skill, lessons: 4 } : skill,
          ),
        },
        inputVersion: fns.add(current.inputVersion, 1),
      })),
    );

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

    await expect(prisma.orm.public.Plan.where({ goalId }).first()).resolves.toMatchObject({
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

  it("returns a tested-out lesson to its place when undo restores it", async () => {
    const { goalId, userId } = await seedPathPersonaCopy({
      copyKey: "undo-test-out",
      email: "undo-test-out@zoonk.test",
      persona: "stocks",
    });

    sessionBoundary.getSession.mockResolvedValue({ user: { id: userId } });
    await refreshGoalPath({ goalId });

    const lesson = await prisma.orm.public.PlanItem.where((row) =>
      and(
        row.kind.eq("lesson"),
        row.lessonId.isNotNull(),
        row.plan.some((entry) => entry.goalId.eq(goalId)),
        row.status.eq("todo"),
      ),
    )
      .orderBy((row) => row.position.asc())
      .firstOrThrow();

    const now = new Date();

    await prisma.transaction(async (tx) => {
      await found(
        tx.orm.public.PlanItem.where({ id: lesson.id }).updateAll({
          completedAt: now,
          status: "testedOut",
        }),
      );

      await recordTestOutChange({
        goalId,
        itemIds: [lesson.id],
        now,
        receipt: "chapter/placement-receipt",
        timeZone: "UTC",
        tx,
        userId,
      });
    });

    const change = await prisma.orm.public.PlanChange.where({
      kind: "testedOut",
      planId: lesson.planId,
    }).firstOrThrow();

    await expect(refreshGoalPath({ goalId })).resolves.toStrictEqual({ status: "refreshed" });

    await expect(readPathEditResult({ changeId: change.id, goalId })).resolves.toMatchObject({
      change: { canUndo: true },
      status: "ready",
    });

    await expect(
      decidePathChange({ changeId: change.id, decision: { status: "undone" }, goalId }),
    ).resolves.toMatchObject({ change: { status: "undone" }, status: "updated" });

    await expect(
      prisma.orm.public.PlanItem.where({ id: lesson.id }).first(),
    ).resolves.toMatchObject({ position: lesson.position, status: "todo" });
  });
});
