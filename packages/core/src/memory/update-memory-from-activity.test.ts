import {
  type ExtractedMemoryFact,
  extractMemoryFacts,
} from "@zoonk/ai/tasks/memory/memory-extraction";
import { gateMemoryFact } from "@zoonk/ai/tasks/memory/memory-gate";
import { reconcileMemoryFact } from "@zoonk/ai/tasks/memory/memory-reconcile";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { getCurrentUserMemory } from "./get-current-user-memory";
import { proposeOnboardingMemory, rememberMemoryCandidate } from "./memory-follow-ups";
import { gateMemoryCandidate } from "./remember-candidate";
import { undoMemoryChanges } from "./undo-memory-changes";
import { proposeMemoryUpdate, updateMemoryFromActivity } from "./update-memory-from-activity";

const PROVENANCE = {
  generatedAt: "2026-09-26T12:00:00.000Z",
  model: "openai/gpt-6-luna",
  promptVersion: "memory-extraction-test",
  runId: "run-memory-test",
};

function extracted(fact: Partial<ExtractedMemoryFact>): ExtractedMemoryFact {
  return {
    category: "goals",
    evidence: "I want to study Law",
    expiresOn: null,
    intent: "remember",
    origin: "said",
    statement: "Wants Law",
    ...fact,
  };
}

function mockExtraction(facts: ExtractedMemoryFact[]) {
  vi.mocked(extractMemoryFacts).mockResolvedValue({
    data: { facts },
    provenance: PROVENANCE,
  } as Awaited<ReturnType<typeof extractMemoryFacts>>);
}

function mockGate(decision: "keep" | "notLasting" | "sensitive", sensitive = false) {
  vi.mocked(gateMemoryFact).mockResolvedValue({ decision, sensitive } as Awaited<
    ReturnType<typeof gateMemoryFact>
  >);
}

function mockReconcile(
  decision: NonNullable<Awaited<ReturnType<typeof reconcileMemoryFact>>>["decision"],
) {
  vi.mocked(reconcileMemoryFact).mockResolvedValue({ decision } as Awaited<
    ReturnType<typeof reconcileMemoryFact>
  >);
}

function chat(userId: string, text = "I switched from Medicine to Law") {
  return {
    source: {
      id: "chat-1",
      kind: "chat" as const,
      language: "en",
      messages: [{ role: "learner" as const, text }],
    },
    timeZone: "America/Sao_Paulo",
    userId,
  };
}

const OLD_DATE = "Has the ENEM on November 8";
const NEW_DATE = "Has the ENEM on November 15";

async function newerNotes({
  userId,
  goals,
  routines = 0,
}: {
  userId: string;
  goals: number;
  routines?: number;
}) {
  await db
    .insert(tables.memoryFacts)
    .values(
      Array.from({ length: goals + routines }, (_, index) => ({
        category: index < goals ? ("goals" as const) : ("routine" as const),
        origin: "said" as const,
        statement:
          index < goals ? `Wants to learn topic ${index}` : `Studies for ENEM at ${index} pm`,
        userId,
      })),
    );
}

function replaceWhenVisible(statement: string) {
  vi.mocked(reconcileMemoryFact).mockImplementation(async ({ existing }) => {
    const index = existing.findIndex((fact) => fact.statement === statement);

    return { decision: index === -1 ? { action: "add" } : { action: "replace", index } } as Awaited<
      ReturnType<typeof reconcileMemoryFact>
    >;
  });
}

describe(updateMemoryFromActivity, () => {
  beforeEach(() => {
    mockGate("keep");
    vi.mocked(reconcileMemoryFact).mockResolvedValue(null);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("adds a new fact from a chat with its source, confidence and provenance", async () => {
    const user = await userFixture();
    mockExtraction([extracted({ expiresOn: "2099-11-08" })]);

    const changes = await updateMemoryFromActivity(chat(user.id));

    expect(changes).toMatchObject([
      { action: "added", fact: { statement: "Wants Law" }, previous: null },
    ]);

    expect(extractMemoryFacts).toHaveBeenCalledWith(
      expect.objectContaining({
        input: "Learner: I switched from Medicine to Law",
        language: "en",
        source: "chat",
        wait: "soon",
      }),
    );

    const stored = foundRow(await db.query.memoryFacts.findFirst({ where: { userId: user.id } }));

    expect(stored).toMatchObject({
      category: "goals",
      confidence: 0.9,
      expiresAt: new Date("2099-11-09T00:00:00.000Z"),
      model: "openai/gpt-6-luna",
      origin: "said",
      promptVersion: "memory-extraction-test",
      runId: "run-memory-test",
      sensitive: false,
      sourceRef: { id: "chat-1", kind: "chat" },
      status: "active",
    });

    expect(gateMemoryFact).toHaveBeenCalledWith({
      analytics: { contentScope: "personal", distinctId: user.id },
      candidate: expect.objectContaining({
        evidence: "I want to study Law",
        statement: "Wants Law",
      }),
    });
  });

  it("reads a chat's relative dates from the learner's day, not UTC's", async () => {
    vi.useFakeTimers({ now: new Date("2026-09-27T02:00:00.000Z"), toFake: ["Date"] });
    const user = await userFixture();
    await goalFixture({ timezone: "America/Sao_Paulo", userId: user.id });
    mockExtraction([]);

    await updateMemoryFromActivity({ source: chat(user.id).source, userId: user.id });

    expect(extractMemoryFacts).toHaveBeenCalledWith(
      expect.objectContaining({ today: "2026-09-26" }),
    );
  });

  it("keeps the time zone the source gives over the active goal's", async () => {
    vi.useFakeTimers({ now: new Date("2026-09-27T02:00:00.000Z"), toFake: ["Date"] });
    const user = await userFixture();
    await goalFixture({ timezone: "America/Sao_Paulo", userId: user.id });
    mockExtraction([]);

    await updateMemoryFromActivity({ ...chat(user.id), timeZone: "Asia/Tokyo" });

    expect(extractMemoryFacts).toHaveBeenCalledWith(
      expect.objectContaining({ today: "2026-09-27" }),
    );
  });

  it("replaces the fact a new one updates, and undo puts the old one back", async () => {
    const user = await signInLearner();
    const medicine = await memoryFactFixture({ statement: "Wants Medicine", userId: user.id });
    mockExtraction([extracted({})]);
    mockReconcile({ action: "replace", index: 0 });

    const [change] = await updateMemoryFromActivity(chat(user.id));

    expect(change).toMatchObject({
      action: "replaced",
      fact: { statement: "Wants Law" },
      previous: { id: medicine.id, statement: "Wants Medicine" },
    });

    expect(reconcileMemoryFact).toHaveBeenCalledWith({
      analytics: { contentScope: "personal", distinctId: user.id },
      existing: [expect.objectContaining({ id: medicine.id })],
      fact: expect.objectContaining({ intent: "remember", statement: "Wants Law" }),
    });

    const replaced = foundRow(await db.query.memoryFacts.findFirst({ where: { id: medicine.id } }));

    expect(replaced).toMatchObject({ status: "superseded", supersededById: change?.fact?.id });

    await undoMemoryChanges({
      changes: [{ factId: change?.fact?.id ?? null, previousFactId: medicine.id }],
    });

    const active = await db.query.memoryFacts.findMany({
      where: { status: "active", userId: user.id },
    });

    expect(active.map((fact) => fact.statement)).toStrictEqual(["Wants Medicine"]);
  });

  it("keeps only the corrected exam date after newer goals or matching routines", async () => {
    mockExtraction([extracted({ statement: NEW_DATE })]);
    replaceWhenVisible(OLD_DATE);

    async function examDates({ goals, routines }: { goals: number; routines: number }) {
      const { id: userId } = await userFixture();
      mockSession(userId);
      await memoryFactFixture({ createdAt: new Date("2020-01-01"), statement: OLD_DATE, userId });
      await newerNotes({ goals, routines, userId });
      await updateMemoryFromActivity(chat(userId, "My ENEM moved to November 15"));

      const facts = (await getCurrentUserMemory())!.facts;

      return facts
        .filter((fact) => fact.category === "goals" && fact.statement.includes("ENEM"))
        .map((fact) => fact.statement);
    }

    const eightGoals = await examDates({ goals: 8, routines: 0 });
    const fiveGoalsAndThreeRoutines = await examDates({ goals: 5, routines: 3 });

    const crowdedCategory = await examDates({ goals: 225, routines: 0 });

    expect({ crowdedCategory, eightGoals, fiveGoalsAndThreeRoutines }).toStrictEqual({
      crowdedCategory: [NEW_DATE],
      eightGoals: [NEW_DATE],
      fiveGoalsAndThreeRoutines: [NEW_DATE],
    });
  });

  it("reconciles a move against a differently worded background fact on a workflow replay", async () => {
    const [{ id: userId }, other] = await Promise.all([userFixture(), userFixture()]);
    const statement = "Moved to São Paulo last month";
    const previous = "Lives in Recife";

    const [home] = await Promise.all([
      memoryFactFixture({
        category: "background",
        createdAt: new Date("2020-01-01"),
        statement: previous,
        userId,
      }),
      memoryFactFixture({ statement, userId: other.id }),
      memoryFactFixture({ expiresAt: new Date("2020-01-01"), statement, userId }),
      memoryFactFixture({ statement, status: "deleted", userId }),
    ]);

    mockExtraction([extracted({ category: "context", statement })]);
    replaceWhenVisible(previous);
    const proposed = await proposeMemoryUpdate(chat(userId, statement));

    const input = {
      candidate: proposed!.candidates[0]!,
      context: proposed!.context,
      gate: { sensitive: false },
    };

    await expect(rememberMemoryCandidate(input)).resolves.toMatchObject({
      action: "replaced",
      previous: { id: home.id },
    });

    await expect(rememberMemoryCandidate(input)).resolves.toBeNull();

    const active = await db.query.memoryFacts.findMany({
      where: { expiresAt: { isNull: true }, status: "active", userId },
    });

    expect(active).toMatchObject([{ statement }]);
  });

  it("finds a job to forget past unrelated batches without removing another learner's fact", async () => {
    const [{ id: userId }, other] = await Promise.all([userFixture(), userFixture()]);
    const statement = "Works as a nurse";

    const [job, foreign] = await Promise.all([
      memoryFactFixture({ category: "background", statement, userId }),
      memoryFactFixture({ category: "background", statement, userId: other.id }),
    ]);

    await newerNotes({ goals: 225, userId });

    mockExtraction([
      extracted({ category: "context", intent: "forget", statement: "Quit the hospital job" }),
    ]);

    vi.mocked(reconcileMemoryFact).mockImplementation(async ({ existing }) => {
      const index = existing.findIndex((fact) => fact.statement === statement);

      return {
        decision: index === -1 ? { action: "ignore" } : { action: "remove", index },
      } as Awaited<ReturnType<typeof reconcileMemoryFact>>;
    });

    const changes = await updateMemoryFromActivity(chat(userId, "I quit my hospital job"));

    expect(changes).toMatchObject([{ action: "removed", previous: { id: job.id } }]);

    const batches = vi.mocked(reconcileMemoryFact).mock.calls.map(([input]) => input.existing);

    expect(batches).toHaveLength(13);
    expect(batches.every((batch) => batch.length <= 8)).toBe(true);
    expect(new Set(batches.flat().map((fact) => fact.statement)).size).toBe(100);

    await expect(
      db.query.memoryFacts.findFirst({ where: { id: foreign.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "active" });
  });

  it("saves a concurrent replay only once", async () => {
    const { id: userId } = await userFixture();
    mockExtraction([extracted({})]);

    await Promise.all([
      updateMemoryFromActivity(chat(userId)),
      updateMemoryFromActivity(chat(userId)),
    ]);

    await expect(db.query.memoryFacts.findMany({ where: { userId } })).resolves.toMatchObject([
      { statement: "Wants Law" },
    ]);
  });

  it("leaves memory untouched if a later batch fails", async () => {
    const { id: userId } = await userFixture();
    await newerNotes({ goals: 9, userId });
    mockExtraction([extracted({})]);

    vi.mocked(reconcileMemoryFact)
      .mockResolvedValueOnce({ decision: { action: "add" } } as Awaited<
        ReturnType<typeof reconcileMemoryFact>
      >)
      .mockRejectedValueOnce(new Error("model down"));

    await expect(updateMemoryFromActivity(chat(userId))).rejects.toThrow("model down");

    await expect(
      db.$count(tables.memoryFacts, eq(tables.memoryFacts.userId, userId)),
    ).resolves.toBe(9);
  });

  it("removes what the learner asks to forget without asking the gate", async () => {
    const user = await userFixture();

    const football = await memoryFactFixture({
      category: "context",
      statement: "Plays football on weekends",
      userId: user.id,
    });

    mockExtraction([
      extracted({ category: "context", intent: "forget", statement: "Plays football" }),
    ]);

    mockReconcile({ action: "remove", index: 0 });

    const changes = await updateMemoryFromActivity(chat(user.id, "Forget the football thing"));

    expect(changes).toMatchObject([
      { action: "removed", fact: null, previous: { id: football.id } },
    ]);

    expect(gateMemoryFact).not.toHaveBeenCalled();

    const removed = foundRow(await db.query.memoryFacts.findFirst({ where: { id: football.id } }));

    expect(removed.status).toBe("deleted");
  });

  it("stores nothing the gate drops and never adds a fact to forget", async () => {
    const user = await userFixture();

    mockExtraction([
      extracted({ category: "background", statement: "Has asthma" }),
      extracted({ intent: "forget", statement: "Wants Medicine" }),
    ]);

    mockGate("sensitive", true);

    await expect(updateMemoryFromActivity(chat(user.id))).resolves.toStrictEqual([]);

    await expect(
      db.$count(tables.memoryFacts, eq(tables.memoryFacts.userId, user.id)),
    ).resolves.toBe(0);
  });

  it("keeps a sensitive fact the learner asked to remember, flagged as sensitive", async () => {
    const user = await userFixture();
    mockExtraction([extracted({ category: "learning", statement: "Has ADHD" })]);
    mockGate("keep", true);

    await updateMemoryFromActivity(chat(user.id, "Remember that I have ADHD"));

    const stored = foundRow(await db.query.memoryFacts.findFirst({ where: { userId: user.id } }));

    expect(stored).toMatchObject({ sensitive: true, statement: "Has ADHD" });
  });

  it("ignores an exact repeat without asking the reconcile model", async () => {
    const user = await userFixture();

    await memoryFactFixture({
      createdAt: new Date("2020-01-01"),
      statement: "Wants law",
      userId: user.id,
    });

    await newerNotes({ goals: 101, userId: user.id });
    mockExtraction([extracted({ statement: "Wants Law" })]);

    await expect(updateMemoryFromActivity(chat(user.id))).resolves.toStrictEqual([]);

    await expect(
      db.$count(tables.memoryFacts, eq(tables.memoryFacts.userId, user.id)),
    ).resolves.toBe(102);

    mockExtraction([extracted({ category: "context", intent: "forget", statement: "Wants Law" })]);

    await expect(
      updateMemoryFromActivity(chat(user.id, "Forget my law goal")),
    ).resolves.toMatchObject([{ action: "removed", previous: { statement: "Wants law" } }]);

    expect(reconcileMemoryFact).not.toHaveBeenCalled();
  });

  it("learns nothing while memory is off", async () => {
    const user = await userFixture();
    await learningProfileFixture({ memoryEnabled: false, userId: user.id });

    await expect(updateMemoryFromActivity(chat(user.id))).resolves.toStrictEqual([]);
    expect(extractMemoryFacts).not.toHaveBeenCalled();
  });

  it("doesn't read another learner's goal", async () => {
    const [owner, learner] = await Promise.all([userFixture(), userFixture()]);
    const goal = await goalFixture({ userId: owner.id });

    await expect(
      updateMemoryFromActivity({
        source: { goalId: goal.id, kind: "onboarding" },
        userId: learner.id,
      }),
    ).resolves.toStrictEqual([]);

    expect(extractMemoryFacts).not.toHaveBeenCalled();
  });

  it.each([
    { activeCount: 0, data: { status: "superseded" as const } },
    { activeCount: 1, data: { statement: "Wants to study physics" } },
  ])("preserves a concurrent edit to the target ($data)", async ({ data, activeCount }) => {
    const user = await userFixture();
    const medicine = await memoryFactFixture({ statement: "Wants Medicine", userId: user.id });
    mockExtraction([extracted({})]);

    vi.mocked(reconcileMemoryFact).mockImplementation(async () => {
      await db.update(tables.memoryFacts).set(data).where(eq(tables.memoryFacts.id, medicine.id));

      return { decision: { action: "replace", index: 0 } } as Awaited<
        ReturnType<typeof reconcileMemoryFact>
      >;
    });

    await expect(updateMemoryFromActivity(chat(user.id))).resolves.toStrictEqual([]);

    const active = await db.$count(
      tables.memoryFacts,
      matching.memoryFacts({ status: "active", userId: user.id }),
    );

    expect(active).toBe(activeCount);
  });
});

describe("memory as follow-up steps", () => {
  it("proposes onboarding's facts, then gates and saves each one on its own", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ prompt: "Quero Direito", userId: user.id });
    mockGate("keep");
    vi.mocked(reconcileMemoryFact).mockResolvedValue(null);

    mockExtraction([
      extracted({ statement: "Wants Law" }),
      extracted({ statement: "Works nights" }),
    ]);

    const proposed = await proposeOnboardingMemory({ goalId: goal.id, userId: user.id });
    const candidate = proposed?.candidates[0];

    expect(proposed?.candidates.map((each) => each.statement)).toStrictEqual([
      "Wants Law",
      "Works nights",
    ]);

    await expect(
      db.$count(tables.memoryFacts, eq(tables.memoryFacts.userId, user.id)),
    ).resolves.toBe(0);

    if (!proposed || !candidate) {
      throw new Error("Onboarding proposed no facts");
    }

    await expect(
      gateMemoryCandidate({ candidate, context: proposed.context }),
    ).resolves.toStrictEqual({ sensitive: false });

    expect(gateMemoryFact).toHaveBeenCalledWith({
      analytics: { contentScope: "personal", distinctId: user.id, goalId: goal.id },
      candidate,
    });

    await rememberMemoryCandidate({
      candidate,
      context: proposed.context,
      gate: { sensitive: false },
    });

    await expect(
      db.query.memoryFacts.findMany({ columns: { statement: true }, where: { userId: user.id } }),
    ).resolves.toStrictEqual([{ statement: "Wants Law" }]);
  });

  it("throws a failed gate, so its step retries before anything is saved", async () => {
    const user = await userFixture();
    vi.mocked(gateMemoryFact).mockRejectedValueOnce(new Error("model down"));
    mockExtraction([extracted({})]);

    const proposed = await proposeMemoryUpdate(chat(user.id));
    const candidate = proposed?.candidates[0];

    if (!proposed || !candidate) {
      throw new Error("The chat proposed no facts");
    }

    await expect(gateMemoryCandidate({ candidate, context: proposed.context })).rejects.toThrow(
      "model down",
    );

    await expect(
      db.$count(tables.memoryFacts, eq(tables.memoryFacts.userId, user.id)),
    ).resolves.toBe(0);
  });
});
