import { db, eq, foundRow, tables } from "@zoonk/db";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { isJsonObject } from "@zoonk/utils/json";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { deleteBuddyConversation } from "../lesson-questions/delete-buddy-conversation";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { seenQuote } from "./_test-utils/seen-quote";
import { toPlanChangePayload } from "./_utils/plan-change-payload";
import { createGoalPath } from "./create-goal-plan";
import { getGoalPath } from "./get-goal-plan";
import { decidePathChange } from "./path/decide-path-change";
import { proposePathChange } from "./path/edit-path";
import { refreshGoalPath } from "./refresh-goal-path";

async function setup() {
  const [user, library] = await Promise.all([
    userFixture(),
    planLibraryFixture({
      skills: [
        { area: "Math", lessons: 2 },
        { area: "Biology", lessons: 0, size: 2 },
      ],
    }),
  ]);

  const { goal, plan } = await unplannedGoalFixture({ userId: user.id });
  await createGoalPath({ goalId: goal.id, graph: library.graph });
  mockSession(user.id);

  return { goal, library, plan };
}

async function proposeSkipBiology(goalId: string) {
  const proposal = await proposePathChange({
    goalId,
    operations: [{ areas: ["Biology"], kind: "skipAreas" }],
    reason: "Focus on math.",
    source: "memory",
  });

  if (proposal.status !== "proposed") {
    throw new Error(`Expected a content proposal, got ${proposal.status}`);
  }

  return proposal.changeId;
}

async function apply(goalId: string, changeId: string) {
  return decidePathChange({
    changeId,
    decision: { quote: await seenQuote(changeId), status: "applied" },
    goalId,
  });
}

function undo(goalId: string, changeId: string) {
  return decidePathChange({ changeId, decision: { status: "undone" }, goalId });
}

function learnedPath(planId: string) {
  return db.query.planItems.findMany({
    columns: { lessonId: true, skillId: true, status: true },
    orderBy: { position: "asc" },
    where: { kind: "lesson", planId },
  });
}

describe("undoing an applied content suggestion", () => {
  it("keeps a pending suggestion answerable on Plan after deleting its conversation", async () => {
    const { goal } = await setup();

    const proposal = await proposePathChange({
      goalId: goal.id,
      operations: [{ areas: ["Biology"], kind: "skipAreas" }],
      reason: "Focus on math.",
      source: "planEdit",
    });

    if (proposal.status !== "proposed") {
      throw new Error(proposal.status);
    }

    const thread = foundRow(
      await db
        .insert(tables.lessonQuestionThreads)
        .values({ goalId: goal.id, kind: "plan", userId: goal.userId })
        .returning(),
    );

    await db
      .insert(tables.lessonQuestions)
      .values({
        contextKind: "plan",
        contextSnapshot: {},
        goalId: goal.id,
        planChangeId: proposal.changeId,
        question: "Focus on math",
        requestFingerprint: "test",
        requestId: crypto.randomUUID(),
        status: "completed",
        threadId: thread.id,
      });

    const before = await getGoalPath(goal.id);

    expect(before.status).toBe("ready");
    expect(before.status === "ready" && before.plan.buddyProposals).toBeUndefined();

    await expect(
      deleteBuddyConversation({ conversationId: thread.id, goalId: goal.id }),
    ).resolves.toStrictEqual({ status: "deleted" });

    const path = await getGoalPath(goal.id);
    const change = path.status === "ready" ? path.plan.buddyProposals?.[0] : null;

    expect(change).toMatchObject({ canApply: true, id: proposal.changeId });

    await expect(
      decidePathChange({
        changeId: proposal.changeId,
        decision: { quote: change?.quote ?? null, status: "applied" },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({ change: { status: "applied" } });
  });

  it("restores the lesson order and lets the learner apply the suggestion again", async () => {
    const { goal, plan } = await setup();
    const before = await learnedPath(plan.id);
    const changeId = await proposeSkipBiology(goal.id);

    await expect(apply(goal.id, changeId)).resolves.toMatchObject({
      change: { canUndo: true, status: "applied" },
      status: "updated",
    });

    await expect(learnedPath(plan.id)).resolves.toHaveLength(before.length - 1);

    await expect(undo(goal.id, changeId)).resolves.toMatchObject({
      change: { canUndo: false, status: "proposed" },
      status: "updated",
    });

    await expect(learnedPath(plan.id)).resolves.toStrictEqual(before);

    await expect(apply(goal.id, changeId)).resolves.toMatchObject({
      change: { status: "applied" },
      status: "updated",
    });
  });

  it("still undoes the suggestion after the lessons the plan waited for are written", async () => {
    const { goal, library, plan } = await setup();
    const changeId = await proposeSkipBiology(goal.id);

    await expect(apply(goal.id, changeId)).resolves.toMatchObject({
      change: { status: "applied" },
    });

    const skillId = library.skills[0]!.id;
    const lesson = await libraryLessonFixture();
    await lessonSkillFixture({ lessonId: lesson.id, skillId });

    await expect(refreshGoalPath({ goalId: goal.id })).resolves.toStrictEqual({
      status: "refreshed",
    });

    await expect(undo(goal.id, changeId)).resolves.toMatchObject({
      change: { status: "proposed" },
      status: "updated",
    });

    await expect(learnedPath(plan.id)).resolves.toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ lessonId: lesson.id }),
        expect.objectContaining({ skillId: library.skills[1]!.id }),
      ]),
    );
  });

  it("restores content from a dated snapshot and hides a proposal with a retired operation", async () => {
    const { goal, plan } = await setup();
    const before = await learnedPath(plan.id);
    const changeId = await proposeSkipBiology(goal.id);

    await expect(apply(goal.id, changeId)).resolves.toMatchObject({
      change: { status: "applied" },
    });

    const [stored, { version }] = await Promise.all([
      db.query.planChangeSnapshots.findFirst({ where: { changeId } }).then(foundRow),
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ]);

    const snapshot = stored.plan;

    if (
      !isJsonObject(snapshot) ||
      !Array.isArray(snapshot.items) ||
      !isJsonObject(snapshot.state) ||
      !isJsonObject(snapshot.state.goal) ||
      !isJsonObject(snapshot.state.settings)
    ) {
      throw new Error("Expected a saved plan snapshot.");
    }

    await Promise.all([
      db
        .update(tables.planChangeSnapshots)
        .set({
          plan: {
            ...snapshot,
            inputsKey: "old-layout",
            items: snapshot.items
              .filter(isJsonObject)
              .map((item) => ({ ...item, minutes: 4, scheduledFor: "2020-09-29" })),
            state: {
              ...snapshot.state,
              goal: { ...snapshot.state.goal, dailyMinutes: 12 },
              settings: { ...snapshot.state.settings, weekdayMinutes: [12, 12, 12, 12, 12, 0, 0] },
            },
          },
        })
        .where(eq(tables.planChangeSnapshots.changeId, changeId)),
      db.update(tables.plans).set({ inputsKey: "old-layout" }).where(eq(tables.plans.id, plan.id)),
      db
        .update(tables.planChanges)
        .set({
          payload: {
            fromProposal: true,
            operations: [
              { areas: ["Biology"], kind: "skipAreas" },
              { kind: "setTargetDate", targetDate: null },
            ],
            source: "memory",
            versionAfter: version,
          },
        })
        .where(eq(tables.planChanges.id, changeId)),
    ]);

    const retired = foundRow(
      await db
        .insert(tables.planChanges)
        .values({
          kind: "edited",
          payload: {
            operations: [
              { areas: ["Math"], kind: "focusAreas" },
              { kind: "setTargetDate", targetDate: null },
            ],
          },
          planId: plan.id,
          reason: "",
          status: "proposed",
        })
        .returning(),
    );

    const view = await getGoalPath(goal.id);

    const changes = view.status === "ready" ? view.plan.changes : [];

    expect(changes).not.toContainEqual(expect.objectContaining({ id: retired.id }));
    expect(changes).toContainEqual(expect.objectContaining({ canUndo: true, id: changeId }));

    await expect(refreshGoalPath({ goalId: goal.id })).resolves.toMatchObject({
      status: "refreshed",
    });

    await expect(undo(goal.id, changeId)).resolves.toMatchObject({
      change: { status: "undone" },
      status: "updated",
    });

    await expect(learnedPath(plan.id)).resolves.toStrictEqual(before);

    await expect(
      db.query.planChanges.findFirst({ where: { id: retired.id } }),
    ).resolves.toMatchObject({ status: "replaced" });
  });
});

describe("answering a suggestion saved before its operation was retired", () => {
  it("answers a declined practice change", async () => {
    const { goal } = await setup();
    const changeId = await proposeSkipBiology(goal.id);

    await db
      .update(tables.planChanges)
      .set({
        payload: toPlanChangePayload({
          operations: [{ amount: "less", kind: "setPractice", until: null }],
          source: "memory",
        }),
      })
      .where(eq(tables.planChanges.id, changeId));

    await expect(
      decidePathChange({ changeId, decision: { status: "declined" }, goalId: goal.id }),
    ).resolves.toMatchObject({ change: { operations: [], status: "declined" }, status: "updated" });
  });
});
