import { explainWrongAnswer } from "@zoonk/ai/tasks/grading/explain-wrong-answer";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import { GUEST_OUT_OF_HELP, useGuestOutOfHelp } from "../../_test-utils/guest-out-of-help";
import { mockSession } from "../../_test-utils/mock-session";
import { signInLearner } from "../../_test-utils/sign-in-learner";
import { generatedTypedItem } from "./_test-utils/generated-items";
import { explainAnswer } from "./explain-answer";
import { toStoredItem } from "./item-content";

function mockExplanation(explanation: string) {
  vi.mocked(explainWrongAnswer).mockResolvedValueOnce({
    data: { explanation },
    provenance: {
      ...generatedProvenance(),
      latencyMs: 1,
      provider: "test",
      requestedModel: "test",
      usage: {},
    },
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });
}

async function createTypedItem() {
  const skill = await skillFixture();
  const { content, format } = toStoredItem(generatedTypedItem());

  return itemFixture({ content, format, language: "en", skillId: skill.id });
}

const typedAnswerStep = {
  acceptedAnswers: ["45", "R$ 45"],
  basis: null,
  keyPoints: ["Takes 25% of 60", "Subtracts it from 60"],
  question: "A R$ 60 shirt is 25% off. How much do you pay?",
  sampleAnswer: "25% of 60 is 15, so you pay R$ 45.",
};

async function createTypedAnswerStep(lesson: Parameters<typeof libraryLessonFixture>[0] = {}) {
  const createdLesson = await libraryLessonFixture({ language: "pt", ...lesson });

  return libraryStepFixture({
    content: typedAnswerStep,
    kind: "typedAnswer",
    lessonId: createdLesson.id,
  });
}

describe(explainAnswer, () => {
  it("returns a failed explanation's assist and counts a successful retry once", async () => {
    const learner = await signInLearner();
    const step = await createTypedAnswerStep();
    const explain = () => explainAnswer({ answer: "R$ 15", target: { stepId: step.id } });
    vi.mocked(explainWrongAnswer).mockRejectedValueOnce(new Error("offline"));

    await expect(explain()).rejects.toThrow("offline");

    mockExplanation("Você encontrou o desconto. Subtraia esse valor do preço.");

    await expect(explain()).resolves.toMatchObject({ status: "explained" });

    await expect(
      db.$count(
        tables.usageRecords,
        matching.usageRecords({ kind: "assist", releasedAt: { isNull: true }, userId: learner.id }),
      ),
    ).resolves.toBe(1);
  });

  it("asks a guest who used today's help to sign up before writing a new explanation", async () => {
    const step = await createTypedAnswerStep();
    await useGuestOutOfHelp();

    await expect(
      explainAnswer({ answer: "R$ 15", target: { stepId: step.id } }),
    ).resolves.toStrictEqual(GUEST_OUT_OF_HELP);

    expect(explainWrongAnswer).not.toHaveBeenCalled();
  });

  it("requires a signed-in learner", async () => {
    mockSession(null);

    await expect(
      explainAnswer({ answer: "chloroplast", target: { itemId: crypto.randomUUID() } }),
    ).resolves.toStrictEqual({ status: "unauthorized" });
  });

  it("explains a wrong answer once and reuses it for the next learner with the same mistake", async () => {
    const [item, learner, nextLearner] = await Promise.all([
      createTypedItem(),
      userFixture(),
      userFixture(),
    ]);

    const target = { itemId: item.id };

    mockSession(learner.id);
    mockExplanation("Chloroplasts make sugar; mitochondria release its energy.");

    const first = await explainAnswer({ answer: "Chloroplast", target });

    const stored = foundRow(
      await db.query.answerExplanations.findFirst({ where: { itemId: item.id } }),
    );

    expect(first).toStrictEqual({
      explanation: "Chloroplasts make sugar; mitochondria release its energy.",
      explanationId: stored.id,
      reused: false,
      status: "explained",
    });

    expect(explainWrongAnswer).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        analytics: { contentScope: "shared", distinctId: learner.id },
        answer: "Chloroplast",
        correctAnswer: "The mitochondria.",
        keyPoints: ["Names the mitochondria"],
        language: "en",
      }),
    );

    mockSession(nextLearner.id);

    const second = await explainAnswer({ answer: " chloroplast. ", target });

    expect(second).toStrictEqual({ ...first, reused: true });
    expect(explainWrongAnswer).toHaveBeenCalledOnce();

    await expect(
      db.$count(tables.answerExplanations, eq(tables.answerExplanations.itemId, item.id)),
    ).resolves.toBe(1);
  });

  it("keeps private lessons' steps to their owner", async () => {
    const [owner, stranger] = await Promise.all([userFixture(), userFixture()]);
    const step = await createTypedAnswerStep({ ownerId: owner.id, visibility: "private" });

    mockSession(stranger.id);

    await expect(
      explainAnswer({ answer: "15", target: { stepId: step.id } }),
    ).resolves.toStrictEqual({ status: "notFound" });

    mockSession(owner.id);
    mockExplanation("Você calculou só o desconto.");

    await expect(
      explainAnswer({ answer: "15", target: { stepId: step.id } }),
    ).resolves.toMatchObject({ status: "explained" });
  });

  it("has nothing to explain for an accepted answer", async () => {
    const [item, learner] = await Promise.all([createTypedItem(), userFixture()]);
    mockSession(learner.id);

    await expect(
      explainAnswer({ answer: "Mitochondria.", target: { itemId: item.id } }),
    ).resolves.toStrictEqual({ status: "correct" });

    expect(explainWrongAnswer).not.toHaveBeenCalled();
  });

  it("rejects blank and oversized answers before any model runs", async () => {
    const [item, learner] = await Promise.all([createTypedItem(), userFixture()]);
    const target = { itemId: item.id };
    mockSession(learner.id);

    const results = await Promise.all([
      explainAnswer({ answer: " ?! ", target }),
      explainAnswer({ answer: "a".repeat(5000), target }),
    ]);

    expect(results).toStrictEqual([{ status: "invalid" }, { status: "invalid" }]);
    expect(explainWrongAnswer).not.toHaveBeenCalled();
  });

  it("only explains typed and spoken items and typed-answer steps", async () => {
    const [skill, lesson, learner] = await Promise.all([
      skillFixture(),
      libraryLessonFixture(),
      userFixture(),
    ]);

    mockSession(learner.id);

    const [multipleChoice, explanationStep] = await Promise.all([
      itemFixture({
        content: {
          context: null,
          options: [
            { isCorrect: true, misconception: null, reason: "Right.", text: "A" },
            { isCorrect: false, misconception: "Mix-up", reason: "Wrong.", text: "B" },
          ],
          question: "Pick one.",
        },
        skillId: skill.id,
      }),
      libraryStepFixture({ lessonId: lesson.id }),
    ]);

    const results = await Promise.all([
      explainAnswer({ answer: "B", target: { itemId: multipleChoice.id } }),
      explainAnswer({ answer: "B", target: { itemId: crypto.randomUUID() } }),
      explainAnswer({ answer: "B", target: { stepId: explanationStep.id } }),
    ]);

    expect(results).toStrictEqual([
      { status: "notFound" },
      { status: "notFound" },
      { status: "notFound" },
    ]);
  });
});
