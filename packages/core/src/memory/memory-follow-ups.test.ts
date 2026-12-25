import {
  type ExtractedMemoryFact,
  extractMemoryFacts,
} from "@zoonk/ai/tasks/memory/memory-extraction";
import { reconcileMemoryFact } from "@zoonk/ai/tasks/memory/memory-reconcile";
import { type LanguageConversationKind, db, foundRow, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { RENTING_SCENARIO } from "@zoonk/testing/fixtures/language";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { proposeCallMemory, rememberMemoryCandidate } from "./memory-follow-ups";
import { updateMemoryFact } from "./update-memory-fact";

const PROVENANCE = {
  generatedAt: "2026-09-26T12:00:00.000Z",
  model: "openai/gpt-6-luna",
  promptVersion: "memory-extraction-test",
  runId: "run-extraction-test",
};

const CALL_TURNS = [
  { speaker: "character" as const, text: "Hi! Are you calling about the apartment?" },
  { speaker: "learner" as const, text: "Yes. I move to Toronto next month for my job." },
];

async function practiceCall({
  kind = "practice",
  library = false,
}: { kind?: LanguageConversationKind; library?: boolean } = {}) {
  const user = await userFixture();

  const goal = library
    ? null
    : await goalFixture({
        kind: "language",
        language: "pt",
        targetLanguage: "en",
        timezone: "America/Sao_Paulo",
        userId: user.id,
      });

  const conversation = foundRow(
    await db
      .insert(tables.languageConversations)
      .values({
        goalId: goal?.id,
        kind,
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

  return { conversationId: conversation.id, timeZone: "America/Sao_Paulo", userId: user.id };
}

describe(proposeCallMemory, () => {
  beforeEach(() => {
    vi.mocked(extractMemoryFacts).mockResolvedValue({
      data: {
        facts: [
          {
            category: "context",
            evidence: "I move to Toronto next month for my job",
            expiresOn: null,
            intent: "remember",
            origin: "said",
            statement: "Está se mudando para Toronto",
          },
        ],
      },
      provenance: PROVENANCE,
    } as Awaited<ReturnType<typeof extractMemoryFacts>>);
  });

  it("reads the call as the learner saw it and saves its facts as from that call", async () => {
    const call = await practiceCall();
    const { conversationId, userId } = call;

    const proposed = await proposeCallMemory({ ...call, turns: CALL_TURNS });

    expect(extractMemoryFacts).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        language: "pt",
        scenario: { situation: RENTING_SCENARIO.situation },
        source: "call",
        targetLanguage: "en",
        turns: CALL_TURNS,
        wait: "later",
      }),
    );

    const [candidate] = proposed?.candidates ?? [];

    if (!proposed || !candidate) {
      throw new Error("Expected a candidate from the call");
    }

    await rememberMemoryCandidate({
      candidate,
      context: proposed.context,
      gate: { sensitive: false },
    });

    await expect(
      db.query.memoryFacts.findFirst({ where: { userId } }).then(foundRow),
    ).resolves.toMatchObject({
      origin: "said",
      sourceRef: { id: conversationId, kind: "call" },
      statement: "Está se mudando para Toronto",
    });
  });

  it("dates what it reads in the goal's time zone, else in the one the call ended in", async () => {
    freezeClock();
    vi.setSystemTime(new Date("2026-11-04T01:30:00Z"));

    const [goalCall, libraryCall] = await Promise.all([
      practiceCall(),
      practiceCall({ library: true }),
    ]);

    await proposeCallMemory({ ...goalCall, timeZone: "Asia/Tokyo", turns: CALL_TURNS });
    await proposeCallMemory({ ...libraryCall, timeZone: "America/Sao_Paulo", turns: CALL_TURNS });

    expect(vi.mocked(extractMemoryFacts).mock.calls.map(([params]) => params.today)).toStrictEqual([
      "2026-11-03",
      "2026-11-03",
    ]);
  });

  it("learns nothing from a mock, an exam task or a call where the learner never spoke", async () => {
    const [mock, examTask, silent] = await Promise.all([
      practiceCall({ kind: "speakingMock" }),
      practiceCall({ kind: "examSpeaking" }),
      practiceCall(),
    ]);

    const proposals = await Promise.all([
      proposeCallMemory({ ...mock, turns: CALL_TURNS }),
      proposeCallMemory({ ...examTask, turns: CALL_TURNS }),
      proposeCallMemory({ ...silent, turns: CALL_TURNS.slice(0, 1) }),
    ]);

    expect(proposals).toStrictEqual([null, null, null]);
    expect(extractMemoryFacts).not.toHaveBeenCalled();
  });

  it("learns nothing while memory is off or from another learner's call", async () => {
    const [call, stranger] = await Promise.all([practiceCall(), userFixture()]);
    await learningProfileFixture({ memoryEnabled: false, userId: call.userId });

    const proposals = await Promise.all([
      proposeCallMemory({ ...call, turns: CALL_TURNS }),
      proposeCallMemory({ ...call, turns: CALL_TURNS, userId: stranger.id }),
    ]);

    expect(proposals).toStrictEqual([null, null]);
    expect(extractMemoryFacts).not.toHaveBeenCalled();
  });
});

function mockReconcileReplacing(statement: string) {
  vi.mocked(reconcileMemoryFact).mockImplementation(async ({ existing }) => {
    const index = existing.findIndex((fact) => fact.statement === statement);

    if (index === -1) {
      throw new Error(`Expected "${statement}" among the related facts`);
    }

    return { decision: { action: "replace", index } } as Awaited<
      ReturnType<typeof reconcileMemoryFact>
    >;
  });
}

function rememberFromCall({
  call,
  intent = "remember",
  statement,
}: {
  call: Awaited<ReturnType<typeof practiceCall>>;
  intent?: ExtractedMemoryFact["intent"];
  statement: string;
}) {
  return rememberMemoryCandidate({
    candidate: {
      category: "background",
      confidence: 0.9,
      evidence: statement,
      expiresAt: null,
      intent,
      origin: "said",
      statement,
    },
    context: {
      language: "pt",
      provenance: null,
      source: { id: call.conversationId, kind: "call" },
      userId: call.userId,
    },
    gate: { sensitive: false },
  });
}

describe("what a call may change", () => {
  it("keeps what the learner said outside a call when a call would replace it, and saves nothing", async () => {
    const call = await practiceCall();

    const job = await memoryFactFixture({
      category: "background",
      sourceRef: { id: null, kind: "onboarding" },
      statement: "Trabalha com TI",
      userId: call.userId,
    });

    mockReconcileReplacing("Trabalha com TI");

    await expect(
      rememberFromCall({ call, statement: "É médico num hospital em Londres" }),
    ).resolves.toBeNull();

    const facts = await db.query.memoryFacts.findMany({ where: { userId: call.userId } });

    expect(facts).toMatchObject([{ id: job.id, statement: "Trabalha com TI", status: "active" }]);
  });

  it("keeps a call's fact the learner corrected when a later call would remove it", async () => {
    const call = await practiceCall();

    const corrected = await memoryFactFixture({
      category: "background",
      confidence: 1,
      sourceRef: { id: crypto.randomUUID(), kind: "call" },
      statement: "Fala espanhol",
      userId: call.userId,
    });

    await expect(
      rememberFromCall({ call, intent: "forget", statement: "Fala espanhol" }),
    ).resolves.toBeNull();

    const kept = foundRow(await db.query.memoryFacts.findFirst({ where: { id: corrected.id } }));

    expect(kept.status).toBe("active");
  });

  it.each([
    { action: "replace", intent: "remember", statement: "Estuda engenharia civil" },
    { action: "remove", intent: "forget", statement: "Parou de estudar engenharia" },
  ] as const)(
    "keeps the learner's correction saved while a call's $action waits on the model",
    async ({ action, intent, statement }) => {
      const call = await practiceCall();

      const earlier = await memoryFactFixture({
        category: "background",
        confidence: 0.9,
        sourceRef: { id: crypto.randomUUID(), kind: "call" },
        statement: "Estuda engenharia",
        userId: call.userId,
      });

      const reconciling = Promise.withResolvers<null>();
      const resume = Promise.withResolvers<null>();

      vi.mocked(reconcileMemoryFact).mockImplementation(async ({ existing }) => {
        const index = existing.findIndex((fact) => fact.statement === earlier.statement);
        reconciling.resolve(null);
        await resume.promise;

        return { decision: { action, index } } as Awaited<ReturnType<typeof reconcileMemoryFact>>;
      });

      const remembering = rememberFromCall({ call, intent, statement });

      await reconciling.promise;
      mockSession(call.userId);
      await updateMemoryFact({ factId: earlier.id, input: { statement: "Estuda medicina" } });
      resume.resolve(null);

      await expect(remembering).resolves.toBeNull();

      await expect(
        db.query.memoryFacts.findMany({ where: { userId: call.userId } }),
      ).resolves.toMatchObject([
        { confidence: 1, id: earlier.id, statement: "Estuda medicina", status: "active" },
      ]);
    },
  );

  it("updates what an earlier call said", async () => {
    const call = await practiceCall();

    const earlier = await memoryFactFixture({
      category: "background",
      confidence: 0.9,
      sourceRef: { id: crypto.randomUUID(), kind: "call" },
      statement: "Estuda engenharia",
      userId: call.userId,
    });

    mockReconcileReplacing("Estuda engenharia");

    await expect(
      rememberFromCall({ call, statement: "Estuda engenharia civil" }),
    ).resolves.toMatchObject({
      action: "replaced",
      fact: { statement: "Estuda engenharia civil" },
      previous: { id: earlier.id },
    });
  });
});
