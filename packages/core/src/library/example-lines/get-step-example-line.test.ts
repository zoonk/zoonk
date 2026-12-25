import { createHash, randomUUID } from "node:crypto";
import { selectRelevantMemoryFacts } from "@zoonk/ai/tasks/memory/memory-relevance";
import { generateExampleLines } from "@zoonk/ai/tasks/variants/example-lines";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { GUEST_OUT_OF_HELP, useGuestOutOfHelp } from "../../_test-utils/guest-out-of-help";
import { mockSession } from "../../_test-utils/mock-session";
import { getStepExampleLine, requestStepExampleLine } from "./get-step-example-line";

const slotContent = {
  exampleLineSlot: { idea: "A discount on something the learner buys." },
  text: "A 25% discount takes a quarter off the price.",
  title: "Discounts",
};

const interestContent = {
  exampleLineSlot: { line: "Renting a bike for longer costs more, even though it's one bike." },
  text: "Paying in installments with interest costs more than the price: 10 payments of R$ 110 for R$ 1.000 add R$ 100.",
  title: "Interest",
};

const discountScreen = { idea: slotContent.exampleLineSlot.idea, text: slotContent.text };
const interestScreen = { line: interestContent.exampleLineSlot.line, text: interestContent.text };

function lineResult(lines: (string | null)[]) {
  return {
    data: { lines },
    provenance: {
      generatedAt: new Date().toISOString(),
      latencyMs: 1,
      model: "openai/gpt-6-luna",
      promptVersion: "test",
      provider: "test",
      requestedModel: "openai/gpt-6-luna",
      runId: randomUUID(),
      usage: {},
    },
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  };
}

function mockLines(lines: (string | null)[]) {
  vi.mocked(generateExampleLines).mockResolvedValueOnce(lineResult(lines));
}

async function createExplanation(content: object = slotContent) {
  const lesson = await libraryLessonFixture({ contentStatus: "completed", language: "pt" });
  return libraryStepFixture({ content, lessonId: lesson.id });
}

async function createTwoSlotLesson() {
  const lesson = await libraryLessonFixture({ contentStatus: "completed", language: "pt" });

  const [check, discount, plain, interest] = await Promise.all([
    libraryStepFixture({ content: slotContent, kind: "check", lessonId: lesson.id, position: 0 }),
    libraryStepFixture({ content: slotContent, lessonId: lesson.id, position: 1 }),
    libraryStepFixture({ content: { text: "A plain idea." }, lessonId: lesson.id, position: 2 }),
    libraryStepFixture({ content: interestContent, lessonId: lesson.id, position: 3 }),
  ]);

  return { check, discount, interest, lesson, plain };
}

async function createLearner() {
  const learner = await userFixture();
  mockSession(learner.id);
  return learner;
}

function shareFact(userId: string, statement = "Works at a pharmacy") {
  return memoryFactFixture({ category: "background", statement, userId });
}

describe(getStepExampleLine, () => {
  it("returns an empty example attempt, then charges the saved line only once", async () => {
    const learner = await createLearner();
    const step = await createExplanation();
    await shareFact(learner.id);
    const request = () => requestStepExampleLine({ stepId: step.id });
    vi.mocked(generateExampleLines).mockRejectedValueOnce(new Error("offline"));

    await expect(request()).rejects.toThrow("offline");

    const used = () =>
      db.$count(
        tables.usageRecords,
        matching.usageRecords({ kind: "assist", releasedAt: { isNull: true }, userId: learner.id }),
      );

    await expect(used()).resolves.toBe(0);

    mockLines(["Na farmácia, 25% de desconto em R$ 40 poupa R$ 10."]);

    await expect(request()).resolves.toMatchObject({ status: "ready" });

    await request();

    await expect(used()).resolves.toBe(1);
  });

  it("excludes support notes on GET and POST while keeping ordinary learning facts", async () => {
    const learner = await createLearner();
    const step = await createExplanation();

    const note = await memoryFactFixture({
      category: "learning",
      sensitive: false,
      sourceRef: { id: "learningSupport", kind: "profile" },
      statement: "I need a quiet room",
      userId: learner.id,
    });

    await expect(getStepExampleLine({ stepId: step.id })).resolves.toMatchObject({
      canRequest: false,
    });

    await expect(requestStepExampleLine({ stepId: step.id })).resolves.toMatchObject({
      canRequest: false,
    });

    expect(generateExampleLines).not.toHaveBeenCalled();

    await memoryFactFixture({
      category: "learning",
      statement: "Likes concrete numbers",
      userId: learner.id,
    });

    mockLines(["A personal line."]);
    await requestStepExampleLine({ stepId: step.id });

    expect(generateExampleLines).toHaveBeenCalledWith(
      expect.objectContaining({ facts: ["Likes concrete numbers"] }),
    );

    await expect(
      db.query.memoryFacts.findFirst({ where: { id: note.id } }).then(foundRow),
    ).resolves.toMatchObject({ lastUsedAt: null });
  });

  it("keeps relevance within the eligible snapshot and marks only the selected facts", async () => {
    const learner = await createLearner();
    const step = await createExplanation();

    const ordinary = await memoryFactFixture({
      category: "learning",
      statement: "Uses round numbers for discounts",
      userId: learner.id,
    });

    const others = await Promise.all(
      Array.from({ length: 11 }, (_, index) => shareFact(learner.id, `Pharmacy detail ${index}`)),
    );

    const note = await memoryFactFixture({
      category: "learning",
      sensitive: false,
      sourceRef: { id: "learningSupport", kind: "profile" },
      statement: "Uses round numbers in a quiet room",
      userId: learner.id,
    });

    vi.mocked(selectRelevantMemoryFacts).mockImplementationOnce(async ({ facts }) =>
      facts.filter((fact) => fact.statement === ordinary.statement),
    );

    await getStepExampleLine({ stepId: step.id });

    expect(selectRelevantMemoryFacts).not.toHaveBeenCalled();

    vi.mocked(generateExampleLines).mockImplementationOnce(async () => {
      await expect(
        db.$count(
          tables.memoryFacts,
          matching.memoryFacts({ lastUsedAt: { isNotNull: true }, userId: learner.id }),
        ),
      ).resolves.toBe(0);

      return lineResult(["A personal line."]);
    });

    await requestStepExampleLine({ stepId: step.id });

    expect(selectRelevantMemoryFacts).toHaveBeenCalledWith(
      expect.objectContaining({ analytics: { contentScope: "personal", distinctId: learner.id } }),
    );

    const candidates = vi.mocked(selectRelevantMemoryFacts).mock.calls[0]?.[0].facts;

    expect(candidates).toStrictEqual(
      expect.arrayContaining([expect.objectContaining({ id: ordinary.id })]),
    );

    expect(candidates).not.toStrictEqual(
      expect.arrayContaining([expect.objectContaining({ id: note.id })]),
    );

    expect(generateExampleLines).toHaveBeenCalledWith(
      expect.objectContaining({ facts: [ordinary.statement] }),
    );

    const marked = await db.query.memoryFacts.findMany({
      where: { lastUsedAt: { isNotNull: true }, userId: learner.id },
    });

    expect(marked.map((fact) => fact.id)).toStrictEqual([ordinary.id]);

    await db
      .update(tables.memoryFacts)
      .set({ statement: "Changed unselected fact" })
      .where(eq(tables.memoryFacts.id, others[0]!.id));

    await expect(getStepExampleLine({ stepId: step.id })).resolves.toMatchObject({
      canRequest: true,
      line: null,
    });
  });

  it("keeps a line saved before where the learner lives was asked, then writes it again once they say", async () => {
    const learner = await createLearner();
    const step = await createExplanation();
    const fact = await shareFact(learner.id);

    const savedBeforeKey = createHash("sha256")
      .update(JSON.stringify({ goal: null, plainWords: false, statements: [fact.statement] }))
      .digest("hex");

    await db
      .insert(tables.stepExampleLines)
      .values({
        contextKey: savedBeforeKey,
        model: "test",
        promptVersion: "test",
        runId: randomUUID(),
        stepId: step.id,
        text: "A line from before.",
        userId: learner.id,
      });

    await expect(getStepExampleLine({ stepId: step.id })).resolves.toMatchObject({
      canRequest: false,
      line: "A line from before.",
    });

    await learningProfileFixture({ homeCountry: "PT", userId: learner.id });

    await expect(getStepExampleLine({ stepId: step.id })).resolves.toMatchObject({
      canRequest: true,
      line: null,
    });

    mockLines(["A line in euros."]);
    await requestStepExampleLine({ stepId: step.id });

    expect(generateExampleLines).toHaveBeenLastCalledWith(
      expect.objectContaining({ learnerHomeCountry: "PT" }),
    );
  });

  it.each(["delete", "memoryOff", "reword"] as const)(
    "discards generated lines and usage marks after %s during generation",
    async (change) => {
      const learner = await createLearner();
      const step = await createExplanation();
      const fact = await shareFact(learner.id);
      const started = Promise.withResolvers<boolean>();
      const release = Promise.withResolvers<boolean>();

      vi.mocked(generateExampleLines).mockImplementationOnce(async () => {
        started.resolve(true);
        await release.promise;
        return lineResult(["A stale line."]);
      });

      const pending = requestStepExampleLine({ stepId: step.id });
      await started.promise;

      try {
        await expect(
          db.query.memoryFacts.findFirst({ where: { id: fact.id } }).then(foundRow),
        ).resolves.toMatchObject({ lastUsedAt: null });

        if (change === "delete") {
          await db
            .update(tables.memoryFacts)
            .set({ status: "deleted" })
            .where(eq(tables.memoryFacts.id, fact.id));
        } else if (change === "reword") {
          await db
            .update(tables.memoryFacts)
            .set({ statement: "Works as a teacher" })
            .where(eq(tables.memoryFacts.id, fact.id));
        } else {
          await learningProfileFixture({ memoryEnabled: false, userId: learner.id });
        }
      } finally {
        release.resolve(true);
      }

      await expect(pending).resolves.toStrictEqual({
        canRequest: change === "reword",
        line: null,
        status: "ready",
      });

      await expect(
        db.$count(tables.stepExampleLines, eq(tables.stepExampleLines.userId, learner.id)),
      ).resolves.toBe(0);

      await expect(
        db.query.memoryFacts.findFirst({ where: { id: fact.id } }).then(foundRow),
      ).resolves.toMatchObject({ lastUsedAt: null });
    },
  );

  it("rolls lines and usage marks back together when a line cannot be stored", async () => {
    const learner = await createLearner();
    const { discount } = await createTwoSlotLesson();
    const fact = await shareFact(learner.id);
    mockLines(["A valid line.", "Invalid\0text"]);

    await expect(requestStepExampleLine({ stepId: discount.id })).rejects.toThrow();

    await expect(
      db.$count(tables.stepExampleLines, eq(tables.stepExampleLines.userId, learner.id)),
    ).resolves.toBe(0);

    await expect(
      db.query.memoryFacts.findFirst({ where: { id: fact.id } }).then(foundRow),
    ).resolves.toMatchObject({ lastUsedAt: null });
  });

  it("reads a missing example without generating, spending help, or marking facts used", async () => {
    const learner = await createLearner();
    const step = await createExplanation();
    const fact = await shareFact(learner.id);

    await expect(getStepExampleLine({ stepId: step.id })).resolves.toStrictEqual({
      canRequest: true,
      line: null,
      status: "ready",
    });

    expect(generateExampleLines).not.toHaveBeenCalled();

    await expect(
      db.$count(tables.stepExampleLines, eq(tables.stepExampleLines.userId, learner.id)),
    ).resolves.toBe(0);

    await expect(
      db.query.memoryFacts.findFirst({ where: { id: fact.id } }).then(foundRow),
    ).resolves.toMatchObject({ lastUsedAt: null });
  });

  it("requires a session and a visible explanation screen", async () => {
    mockSession(null);

    await expect(requestStepExampleLine({ stepId: randomUUID() })).resolves.toStrictEqual({
      status: "unauthorized",
    });

    await createLearner();
    const lesson = await libraryLessonFixture();
    const check = await libraryStepFixture({ kind: "check", lessonId: lesson.id });

    await expect(requestStepExampleLine({ stepId: check.id })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("has no line, and runs no model, without a slot or anything the learner shared", async () => {
    const learner = await createLearner();

    const [noSlot, withSlot] = await Promise.all([
      createExplanation({ text: "A plain idea." }),
      createExplanation(),
    ]);

    await shareFact(learner.id);

    await expect(requestStepExampleLine({ stepId: noSlot.id })).resolves.toStrictEqual({
      canRequest: false,
      line: null,
      status: "ready",
    });

    const stranger = await userFixture();
    mockSession(stranger.id);

    await expect(getStepExampleLine({ stepId: withSlot.id })).resolves.toStrictEqual({
      canRequest: false,
      line: null,
      status: "ready",
    });

    await expect(requestStepExampleLine({ stepId: withSlot.id })).resolves.toStrictEqual({
      canRequest: false,
      line: null,
      status: "ready",
    });

    expect(generateExampleLines).not.toHaveBeenCalled();
  });

  it("asks a guest who used today's help to sign up before writing a line", async () => {
    const [guest, step] = await Promise.all([useGuestOutOfHelp(), createExplanation()]);

    await shareFact(guest.id);

    await expect(getStepExampleLine({ stepId: step.id })).resolves.toStrictEqual({
      canRequest: true,
      line: null,
      status: "ready",
    });

    await expect(requestStepExampleLine({ stepId: step.id })).resolves.toStrictEqual(
      GUEST_OUT_OF_HELP,
    );

    expect(generateExampleLines).not.toHaveBeenCalled();
  });

  it("writes the line from every kind of fact the learner shared and their goal, then reuses it", async () => {
    const learner = await createLearner();
    const step = await createExplanation();

    const [used] = await Promise.all([
      shareFact(learner.id),
      memoryFactFixture({ category: "context", statement: "Lives in Recife", userId: learner.id }),
      memoryFactFixture({
        category: "background",
        sensitive: true,
        statement: "Has asthma",
        userId: learner.id,
      }),
      memoryFactFixture({
        category: "routine",
        statement: "Takes the bus to work every morning",
        userId: learner.id,
      }),
      memoryFactFixture({ category: "goals", statement: "Saving for a car", userId: learner.id }),
      memoryFactFixture({
        category: "learning",
        statement: "Understands faster with numbers",
        userId: learner.id,
      }),
      memoryFactFixture({
        category: "preferences",
        statement: "Likes examples about football",
        userId: learner.id,
      }),
      memoryFactFixture({
        category: "preferences",
        statement: "Old fact",
        status: "superseded",
        userId: learner.id,
      }),
      goalFixture({ title: "Pass the ENEM", userId: learner.id }).then((goal) =>
        learningProfileFixture({ activeGoalId: goal.id, userId: learner.id }),
      ),
    ]);

    mockLines(["Na farmácia, 25% de desconto numa caixa de R$ 40 poupa R$ 10."]);

    const first = await requestStepExampleLine({ stepId: step.id });
    await requestStepExampleLine({ stepId: step.id });
    const second = await getStepExampleLine({ stepId: step.id });

    expect(first).toStrictEqual({
      canRequest: false,
      line: "Na farmácia, 25% de desconto numa caixa de R$ 40 poupa R$ 10.",
      status: "ready",
    });

    expect(second).toStrictEqual(first);

    expect(generateExampleLines).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ goal: "Pass the ENEM", language: "pt", screens: [discountScreen] }),
    );

    expect(vi.mocked(generateExampleLines).mock.calls[0]?.[0].facts.toSorted()).toStrictEqual([
      "Likes examples about football",
      "Lives in Recife",
      "Saving for a car",
      "Takes the bus to work every morning",
      "Understands faster with numbers",
      "Works at a pharmacy",
    ]);

    const fact = foundRow(await db.query.memoryFacts.findFirst({ where: { id: used.id } }));

    expect(fact.lastUsedAt).toBeInstanceOf(Date);
  });

  it("writes every slot of a lesson in one call, even when its screens are asked at once", async () => {
    const learner = await createLearner();
    const { check, discount, interest, plain } = await createTwoSlotLesson();
    await shareFact(learner.id);

    mockLines([
      "Na farmácia, 25% de desconto numa caixa de R$ 40 poupa R$ 10.",
      "Se você parcelar um celular de R$ 1.000 em 10 vezes de R$ 110, paga R$ 100 de juros.",
    ]);

    const [onDiscount, onInterest] = await Promise.all([
      requestStepExampleLine({ stepId: discount.id }),
      requestStepExampleLine({ stepId: interest.id }),
    ]);

    expect(onDiscount).toStrictEqual({
      canRequest: false,
      line: "Na farmácia, 25% de desconto numa caixa de R$ 40 poupa R$ 10.",
      status: "ready",
    });

    expect(onInterest).toStrictEqual({
      canRequest: false,
      line: "Se você parcelar um celular de R$ 1.000 em 10 vezes de R$ 110, paga R$ 100 de juros.",
      status: "ready",
    });

    expect(generateExampleLines).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ screens: [discountScreen, interestScreen] }),
    );

    await expect(requestStepExampleLine({ stepId: interest.id })).resolves.toStrictEqual(
      onInterest,
    );

    await expect(requestStepExampleLine({ stepId: plain.id })).resolves.toStrictEqual({
      canRequest: false,
      line: null,
      status: "ready",
    });

    expect(generateExampleLines).toHaveBeenCalledOnce();

    await expect(requestStepExampleLine({ stepId: check.id })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("writes the lesson's lines again when what the learner shared changes", async () => {
    const learner = await createLearner();
    const { discount, interest } = await createTwoSlotLesson();
    await shareFact(learner.id);

    mockLines(["Na farmácia, 25% de desconto numa caixa de R$ 40 poupa R$ 10.", null]);
    await requestStepExampleLine({ stepId: discount.id });

    await shareFact(learner.id, "Moved to Toronto");

    await expect(getStepExampleLine({ stepId: interest.id })).resolves.toStrictEqual({
      canRequest: true,
      line: null,
      status: "ready",
    });

    expect(generateExampleLines).toHaveBeenCalledOnce();

    mockLines([
      "Em Toronto, 25% off num casaco de 80 dólares poupa 20.",
      "Se você parcelar uma bicicleta de 1.000 dólares em Toronto, os juros somam 100.",
    ]);

    await expect(requestStepExampleLine({ stepId: interest.id })).resolves.toStrictEqual({
      canRequest: false,
      line: "Se você parcelar uma bicicleta de 1.000 dólares em Toronto, os juros somam 100.",
      status: "ready",
    });

    await expect(requestStepExampleLine({ stepId: discount.id })).resolves.toStrictEqual({
      canRequest: false,
      line: "Em Toronto, 25% off num casaco de 80 dólares poupa 20.",
      status: "ready",
    });

    expect(generateExampleLines).toHaveBeenCalledTimes(2);

    expect(generateExampleLines).toHaveBeenLastCalledWith(
      expect.objectContaining({
        facts: expect.arrayContaining(["Moved to Toronto", "Works at a pharmacy"]),
        screens: [discountScreen, interestScreen],
      }),
    );

    await expect(
      db.$count(
        tables.stepExampleLines,
        matching.stepExampleLines({
          stepId: { in: [discount.id, interest.id] },
          userId: learner.id,
        }),
      ),
    ).resolves.toBe(2);
  });

  it("hands the model this lesson's lines first, then the learner's latest from other lessons", async () => {
    const learner = await createLearner();
    await shareFact(learner.id);

    const [older, newer] = await Promise.all([createExplanation(), createExplanation()]);

    mockLines(["Na farmácia, um desconto de 10% numa caixa de R$ 30 tira R$ 3."]);
    await requestStepExampleLine({ stepId: older.id });
    mockLines(["No caixa da farmácia, o troco de R$ 50 por R$ 38 é R$ 12."]);
    await requestStepExampleLine({ stepId: newer.id });

    const current = await libraryLessonFixture({ contentStatus: "completed", language: "pt" });
    const discount = await libraryStepFixture({ content: slotContent, lessonId: current.id });
    mockLines(["Na farmácia, 25% de desconto numa caixa de R$ 40 poupa R$ 10."]);
    await requestStepExampleLine({ stepId: discount.id });

    const interest = await libraryStepFixture({ content: interestContent, lessonId: current.id });
    mockLines([null]);

    await expect(requestStepExampleLine({ stepId: interest.id })).resolves.toStrictEqual({
      canRequest: false,
      line: null,
      status: "ready",
    });

    await expect(getStepExampleLine({ stepId: interest.id })).resolves.toStrictEqual({
      canRequest: false,
      line: null,
      status: "ready",
    });

    expect(generateExampleLines).toHaveBeenLastCalledWith(
      expect.objectContaining({
        earlierLines: [
          "Na farmácia, 25% de desconto numa caixa de R$ 40 poupa R$ 10.",
          "No caixa da farmácia, o troco de R$ 50 por R$ 38 é R$ 12.",
          "Na farmácia, um desconto de 10% numa caixa de R$ 30 tira R$ 3.",
        ],
        screens: [interestScreen],
      }),
    );

    await expect(requestStepExampleLine({ stepId: discount.id })).resolves.toStrictEqual({
      canRequest: false,
      line: "Na farmácia, 25% de desconto numa caixa de R$ 40 poupa R$ 10.",
      status: "ready",
    });
  });

  it("uses no facts when the learner turned memory off", async () => {
    const learner = await createLearner();
    const step = await createExplanation();

    await Promise.all([
      shareFact(learner.id),
      learningProfileFixture({ memoryEnabled: false, userId: learner.id }),
    ]);

    await expect(requestStepExampleLine({ stepId: step.id })).resolves.toStrictEqual({
      canRequest: false,
      line: null,
      status: "ready",
    });

    expect(generateExampleLines).not.toHaveBeenCalled();
  });
});
