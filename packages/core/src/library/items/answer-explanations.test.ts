import { db, eq, tables } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it } from "vitest";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import { findAnswerExplanation, saveAnswerExplanation } from "./answer-explanations";

async function createItem() {
  const skill = await skillFixture();
  return itemFixture({ format: "typed", skillId: skill.id });
}

describe("shared answer explanations", () => {
  it("keeps explanations apart by item, answer and language", async () => {
    const [item, otherItem] = await Promise.all([createItem(), createItem()]);

    await saveAnswerExplanation({
      answer: "chloroplast",
      explanation: "Explained in English.",
      language: "en",
      provenance: generatedProvenance(),
      target: { itemId: item.id },
      targetContent: item.content,
    });

    const lookups = await Promise.all([
      findAnswerExplanation({ answer: "chloroplast", language: "pt", target: { itemId: item.id } }),
      findAnswerExplanation({
        answer: "chloroplast",
        language: "en",
        target: { itemId: otherItem.id },
      }),
      findAnswerExplanation({ answer: "ribosome", language: "en", target: { itemId: item.id } }),
      findAnswerExplanation({ answer: " ?! ", language: "en", target: { itemId: item.id } }),
    ]);

    expect(lookups).toStrictEqual([null, null, null, null]);
  });

  it("keeps the first explanation when two learners make the same mistake at once", async () => {
    const item = await createItem();
    const target = { itemId: item.id };

    const [first, second] = await Promise.all(
      ["First explanation.", "Second explanation."].map((explanation) =>
        saveAnswerExplanation({
          answer: "chloroplast",
          explanation,
          language: "en",
          provenance: generatedProvenance(),
          target,
          targetContent: item.content,
        }),
      ),
    );

    expect(first!.id).toBe(second!.id);

    await expect(
      db.$count(tables.answerExplanations, eq(tables.answerExplanations.itemId, item.id)),
    ).resolves.toBe(1);
  });

  it("doesn't store an explanation written for a screen that changed while it was written", async () => {
    const lesson = await libraryLessonFixture();

    const asked = {
      basis: null,
      keyPoints: ["Names the chloroplast"],
      question: "Where?",
      sampleAnswer: "In the chloroplast.",
    };

    const step = await libraryStepFixture({
      content: asked,
      kind: "typedAnswer",
      lessonId: lesson.id,
    });

    await db
      .update(tables.steps)
      .set({ content: { ...asked, keyPoints: ["Names the chloroplast or its membranes"] } })
      .where(eq(tables.steps.id, step.id));

    await expect(
      saveAnswerExplanation({
        answer: "mitochondria",
        explanation: "Written from the old key points.",
        language: "en",
        provenance: generatedProvenance(),
        target: { stepId: step.id },
        targetContent: step.content,
      }),
    ).resolves.toBeNull();

    await expect(
      db.$count(tables.answerExplanations, eq(tables.answerExplanations.stepId, step.id)),
    ).resolves.toBe(0);
  });
});
