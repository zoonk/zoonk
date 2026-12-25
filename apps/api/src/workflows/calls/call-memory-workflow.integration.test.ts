import { extractMemoryFacts } from "@zoonk/ai/tasks/memory/memory-extraction";
import { gateMemoryFact } from "@zoonk/ai/tasks/memory/memory-gate";
import { reconcileMemoryFact } from "@zoonk/ai/tasks/memory/memory-reconcile";
import { db, foundRow, tables } from "@zoonk/db";
import { RENTING_SCENARIO } from "@zoonk/testing/fixtures/language";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { getRun, start } from "workflow/api";
import { startOnce } from "../_shared/run-token";
import { callMemoryWorkflow, getCallMemoryToken } from "./call-memory-workflow";

vi.mock("@zoonk/ai/tasks/memory/memory-extraction", () => ({ extractMemoryFacts: vi.fn() }));
vi.mock("@zoonk/ai/tasks/memory/memory-gate", () => ({ gateMemoryFact: vi.fn() }));
vi.mock("@zoonk/ai/tasks/memory/memory-reconcile", () => ({ reconcileMemoryFact: vi.fn() }));

const NOTHING_TO_REMEMBER = {
  data: { facts: [] },
  provenance: {
    generatedAt: new Date().toISOString(),
    latencyMs: 1,
    model: "openai/gpt-6-luna",
    promptVersion: "v-test",
    provider: "openai",
    requestedModel: "openai/gpt-6-luna",
    runId: "run-test",
    usage: {},
  },
  systemPrompt: "",
  usage: undefined as never,
  userPrompt: "",
};

async function settledCall() {
  const user = await userFixture();

  const conversation = foundRow(
    await db
      .insert(tables.languageConversations)
      .values({
        kind: "practice",
        language: "pt",
        level: "A2",
        minutes: 2,
        scenario: RENTING_SCENARIO,
        targetLanguage: "en",
        titleSnapshot: RENTING_SCENARIO.title,
        userId: user.id,
      })
      .returning(),
  );

  return {
    conversationId: conversation.id,
    timeZone: "UTC",
    turns: [
      { speaker: "character" as const, text: "Hi! Are you calling about the apartment?" },
      { speaker: "learner" as const, text: "Yes. I move to Toronto next month." },
    ],
    userId: user.id,
  };
}

describe(callMemoryWorkflow, () => {
  it("reaches an earlier call's city in a later step and keeps one city on replay", async () => {
    const call = await settledCall();
    const { userId } = call;

    const home = await memoryFactFixture({
      category: "background",
      confidence: 0.9,
      sourceRef: { id: crypto.randomUUID(), kind: "call" },
      statement: "Lives in Recife",
      userId,
    });

    await db
      .insert(tables.memoryFacts)
      .values(
        Array.from({ length: 8 }, (_, index) => ({
          category: "context" as const,
          origin: "said" as const,
          statement: `Plays sport ${index}`,
          userId,
        })),
      );

    const statement = "Moving to Toronto";

    vi.mocked(extractMemoryFacts).mockResolvedValue({
      ...NOTHING_TO_REMEMBER,
      data: {
        facts: [
          {
            category: "context",
            evidence: "I move to Toronto next month",
            expiresOn: null,
            intent: "remember",
            origin: "said",
            statement,
          },
        ],
      },
    });

    vi.mocked(gateMemoryFact).mockResolvedValue({ decision: "keep", sensitive: false } as Awaited<
      ReturnType<typeof gateMemoryFact>
    >);

    vi.mocked(reconcileMemoryFact).mockImplementation(async ({ existing }) => {
      const index = existing.findIndex((fact) => fact.statement === home.statement);

      return {
        decision: index === -1 ? { action: "add" } : { action: "replace", index },
      } as Awaited<ReturnType<typeof reconcileMemoryFact>>;
    });

    const first = await start(callMemoryWorkflow, [call]);
    await first.returnValue;
    const replay = await start(callMemoryWorkflow, [call]);
    await replay.returnValue;

    const active = await db.query.memoryFacts.findMany({ where: { status: "active", userId } });

    expect(
      active.filter((fact) => [home.statement, statement].includes(fact.statement)),
    ).toMatchObject([{ statement }]);

    expect(active).toHaveLength(9);
    expect(reconcileMemoryFact).toHaveBeenCalledTimes(2);
  });

  it("reads a call once when it's asked to twice, the second start answering with the first run", async () => {
    const call = await settledCall();
    const release = Promise.withResolvers<null>();

    vi.mocked(extractMemoryFacts)
      .mockReset()
      .mockImplementationOnce(async () => {
        await release.promise;
        return NOTHING_TO_REMEMBER;
      })
      .mockResolvedValue(NOTHING_TO_REMEMBER);

    const startMemory = () =>
      startOnce(callMemoryWorkflow, [call], getCallMemoryToken(call.conversationId));

    const first = await startMemory();

    await vi.waitFor(() => expect(extractMemoryFacts).toHaveBeenCalledOnce(), {
      interval: 100,
      timeout: 30_000,
    });

    await expect(startMemory()).resolves.toBe(first);

    release.resolve(null);
    await getRun(first).returnValue;

    expect(extractMemoryFacts).toHaveBeenCalledOnce();
  });
});
