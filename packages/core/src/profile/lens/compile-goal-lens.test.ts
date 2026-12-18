import { type CompiledLensEntry, compileLens } from "@zoonk/ai/tasks/profile/compile-lens";
import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { getDailySpendBudgetMicros } from "../../entitlements/limits";
import { listFollowUps } from "../../follow-ups/follow-up-rows";
import { addSaying } from "../sayings/add-saying";
import { removeSaying } from "../sayings/change-saying";
import { finishGoalLens, writeGoalLens } from "./compile-goal-lens";
import { loadGoalLens } from "./load-goal-lens";
import { setLessonOrder } from "./set-lesson-order";

vi.mock("@zoonk/ai/tasks/profile/compile-lens", () => ({ compileLens: vi.fn() }));

function mockEntries(entries: (sayingIds: string[]) => CompiledLensEntry[]) {
  vi.mocked(compileLens).mockImplementation(async ({ sayings }) => ({
    data: { entries: entries(sayings.map(({ id }) => id)) },
    provenance: {
      generatedAt: new Date().toISOString(),
      latencyMs: 1,
      model: "openai/gpt-6-luna",
      promptVersion: "test",
      provider: "test",
      requestedModel: "openai/gpt-6-luna",
      runId: crypto.randomUUID(),
      usage: {},
    },
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  }));
}

async function compileOwed(userId: string) {
  const owed = await listFollowUps(userId);

  await Promise.all(
    owed.map(async (task) => {
      if (task.kind === "compileGoalLens") {
        const lens = await writeGoalLens(task);
        await finishGoalLens({ result: { lens, status: "compiled" }, task });
      }
    }),
  );
}

async function learner() {
  const user = await userFixture();
  const goal = await goalFixture({ userId: user.id });
  await prisma.userLearningProfile.create({ data: { activeGoalId: goal.id, userId: user.id } });
  mockSession(user.id);
  return { goalId: goal.id, userId: user.id };
}

describe("compiling a goal's lens from sayings", () => {
  it("leads with diagrams after a saying asks for mathematical visuals, pointing back to it", async () => {
    const { goalId, userId } = await learner();

    mockEntries(([id = ""]) => [
      { facet: "form", sayingId: id, stance: "lead", value: "diagram" },
      { facet: "form", sayingId: id, stance: "lead", value: "explorable" },
    ]);

    const added = await addSaying({ goalId, text: "For visuals, do mathematical visuals" });
    await compileOwed(userId);

    expect(compileLens).toHaveBeenCalledOnce();

    await expect(
      prisma.usageRecord.findMany({ where: { kind: "assist", userId } }),
    ).resolves.toMatchObject([{ costMicros: expect.any(Number), releasedAt: expect.any(Date) }]);

    await expect(loadGoalLens({ goalId, userId })).resolves.toMatchObject({
      catalogVersion: 1,
      forms: [
        {
          basis: { kind: "saying", text: "For visuals, do mathematical visuals" },
          value: "diagram",
        },
        { stance: "lead", value: "explorable" },
      ],
      order: { setBy: null, value: "tryFirst" },
    });

    if (added.status === "saved") {
      await removeSaying({ id: added.saying.id });
    }

    await compileOwed(userId);

    expect(compileLens).toHaveBeenCalledOnce();
    await expect(loadGoalLens({ goalId, userId })).resolves.toMatchObject({ forms: [] });
  });

  it("compiles at the Assist limit but still observes the daily spend budget", async () => {
    const { userId } = await learner();
    mockEntries(() => []);
    await usageRecordsFixture({ count: 100, kind: "assist", userId });
    await addSaying({ text: "Use diagrams" });
    await compileOwed(userId);

    expect(compileLens).toHaveBeenCalledOnce();

    await usageRecordsFixture({ costMicros: getDailySpendBudgetMicros("free"), count: 1, userId });
    await addSaying({ text: "Explain first" });
    await compileOwed(userId);

    expect(compileLens).toHaveBeenCalledOnce();
  });

  it("returns to the earlier instruction when the newer one is removed", async () => {
    const person = await learner();
    const first = await addSaying({ text: "Explain first" });
    const next = await addSaying({ text: "Let me try first" });

    if (first.status !== "saved" || next.status !== "saved") {
      throw new Error("Expected saved sayings");
    }

    mockEntries(() => [{ facet: "order", sayingId: next.saying.id, value: "tryFirst" }]);
    await compileOwed(person.userId);
    await removeSaying({ id: next.saying.id });

    await expect(loadGoalLens(person)).resolves.toMatchObject({ order: { setBy: null } });

    mockEntries(() => [{ facet: "order", sayingId: first.saying.id, value: "explainFirst" }]);
    await compileOwed(person.userId);

    await expect(loadGoalLens(person)).resolves.toMatchObject({
      order: { basis: { sayingId: first.saying.id }, value: "explainFirst" },
    });
  });

  it("locks an order a saying asks for as the learner's, until they pick another", async () => {
    const { goalId, userId } = await learner();

    mockEntries((ids) =>
      ids.map((id) => ({ facet: "order", sayingId: id, value: "explainFirst" })),
    );

    await addSaying({ text: "Explain it first, then let me try" });
    await compileOwed(userId);

    await expect(loadGoalLens({ goalId, userId })).resolves.toMatchObject({
      order: {
        basis: { kind: "saying", text: "Explain it first, then let me try" },
        setBy: "learner",
        value: "explainFirst",
      },
    });

    await setLessonOrder({ goalId, order: "tryFirst" });
    await addSaying({ text: "Use football examples" });
    await compileOwed(userId);

    await expect(loadGoalLens({ goalId, userId })).resolves.toMatchObject({
      order: { basis: { kind: "pick" }, setBy: "learner", value: "tryFirst" },
    });
  });
});
