import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import {
  answerExplanationFixture,
  libraryStepFixture,
} from "@zoonk/testing/fixtures/library-steps";
import { languageLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it } from "vitest";
import { signInStaffWithPasskey } from "../_test-utils/staff-approval";
import { asStoredJson } from "../_utils/stored-json";
import { COMPANY_WRITER } from "../library/courses/whole-course";
import { toStoredItem } from "../library/items/item-content";
import { toScreenQuestion } from "../library/lessons/_utils/screen-question-item";
import { writtenTemperatureLesson } from "../library/quality/_test-utils/written-lessons";
import { toCheckQuestion } from "../library/steps/_utils/check-question";
import { toStepContent } from "../library/steps/written-screens";
import {
  applyFix,
  approve,
  proposeFix,
  question,
  signInProposer,
} from "./_test-utils/content-fix-steps";
import { proposeContentFix } from "./propose-content-fix";

const fillBlank = playableStepContent.fillBlank;

function sharedTutorAnswer(stepId: string) {
  return db
    .insert(tables.tutorSharedAnswers)
    .values({
      answer: "A cloud maps where the electron is likely to be.",
      model: "test",
      promptVersion: "test",
      question: "Why a cloud?",
      runId: "test",
      stepId,
      suggestion: "simpler",
    })
    .returning()
    .then(foundRow);
}

function setContent(id: string, content: object) {
  return { id, model: "Step", set: { content } };
}

async function bankedCheckFixture(retiredAt: Date | null = null) {
  const [lesson, skill] = await Promise.all([
    libraryLessonFixture({ contentStatus: "completed" }),
    skillFixture(),
  ]);

  const content = { ...question, basis: null };
  const asked = toCheckQuestion(content);

  if (!asked) {
    throw new Error("Expected a standalone check");
  }

  const item = await itemFixture({ ...toStoredItem(asked), retiredAt, skillId: skill.id });

  const step = await libraryStepFixture({
    content,
    itemId: item.id,
    kind: "check",
    lessonId: lesson.id,
    position: 0,
    skillId: skill.id,
  });

  return { content, item, skill, step };
}

describe("banked lesson checks", () => {
  it("keeps the lesson as the source of its bank item and retires the item when staff edits the question", async () => {
    const { content, item, step } = await bankedCheckFixture();

    await signInProposer();

    await expect(
      proposeContentFix({
        changes: [{ id: item.id, model: "Item", set: { content: item.content } }],
        reason: "Edit the bank copy.",
      }),
    ).resolves.toMatchObject({
      message: expect.stringContaining("Fix the lesson screen"),
      status: "invalid",
    });

    const changed = { ...content, question: "Which number is the sum of two and two?" };

    const fix = await proposeFix({
      changes: [setContent(step.id, changed)],
      reason: "Clarify the question.",
    });

    const { key } = await signInStaffWithPasskey();
    await approve({ fixId: fix.id, key });

    const updated = foundRow(
      await db.query.steps.findFirst({ where: { id: step.id }, with: { item: true } }),
    );

    expect(updated.itemId).not.toBe(item.id);

    expect(updated.item).toMatchObject({
      content: { question: changed.question },
      retiredAt: null,
    });

    await expect(
      db.query.items.findFirst({ where: { id: item.id } }).then(foundRow),
    ).resolves.toMatchObject({ retiredAt: expect.any(Date) });
  });

  it("keeps a retired bank question out of the bank after a staff wording edit", async () => {
    const retiredAt = new Date();
    const { content, item, skill, step } = await bankedCheckFixture(retiredAt);

    await signInProposer();
    const changed = { ...content, question: "Which number is the sum of two and two?" };

    const fix = await proposeFix({
      changes: [setContent(step.id, changed)],
      reason: "Clarify the question.",
    });

    const { key } = await signInStaffWithPasskey();
    await approve({ fixId: fix.id, key });

    await expect(
      db.query.steps.findFirst({ where: { id: step.id } }).then(foundRow),
    ).resolves.toMatchObject({ content: { question: changed.question }, itemId: null });

    await expect(db.query.items.findMany({ where: { skillId: skill.id } })).resolves.toMatchObject([
      { id: item.id, retiredAt },
    ]);
  });

  it("keeps a retired bank question out of the bank after a lesson screens edit", async () => {
    const { content, item, skill, step } = await bankedCheckFixture();

    await db
      .update(tables.items)
      .set({ retiredAt: new Date() })
      .where(eq(tables.items.id, item.id));

    await signInProposer();
    const changed = { ...content, question: "Which number is the sum of two and two?" };

    const fix = await proposeFix({
      changes: [
        {
          id: step.lessonId,
          model: "Lesson",
          setScreens: { screens: [{ content: changed, id: step.id }], version: step.version },
        },
      ],
      reason: "Clarify the question.",
    });

    await applyFix(fix.id);

    await expect(
      db.query.steps.findMany({ where: { lessonId: step.lessonId, version: step.version + 1 } }),
    ).resolves.toMatchObject([{ content: { question: changed.question }, itemId: null }]);

    await expect(
      db.$count(tables.items, matching.items({ retiredAt: { isNull: true }, skillId: skill.id })),
    ).resolves.toBe(0);
  });
});

describe("language exercise screens", () => {
  it("fixes a blank's sentence and answer together, deleting what was written from the old screen", async () => {
    const lesson = await libraryLessonFixture({ contentStatus: "completed" });

    const step = await libraryStepFixture({
      content: fillBlank,
      kind: "fillBlank",
      lessonId: lesson.id,
      position: 0,
    });

    await Promise.all([answerExplanationFixture({ stepId: step.id }), sharedTutorAnswer(step.id)]);
    await signInProposer();

    const fixed = {
      ...fillBlank,
      answers: ["cloud of chances"],
      template: "The electron is drawn as a [BLANK] around the nucleus.",
    };

    const fix = await proposeFix({
      changes: [setContent(step.id, fixed)],
      reason: "The blank's sentence was cut short.",
    });

    expect(fix.effects).toStrictEqual(
      expect.arrayContaining([
        { id: step.id, kind: "answerKeyChanged", model: "Step" },
        { id: step.id, kind: "questionChanged", model: "Step" },
        { count: 1, kind: "answerExplanationsDeleted", stepId: step.id },
        { count: 1, kind: "tutorAnswersDeleted", stepId: step.id },
      ]),
    );

    const { key } = await signInStaffWithPasskey();
    await approve({ fixId: fix.id, key });

    await expect(
      db.query.steps.findFirst({ where: { id: step.id } }).then(foundRow),
    ).resolves.toMatchObject({ content: fixed });

    await expect(
      db.$count(tables.answerExplanations, eq(tables.answerExplanations.stepId, step.id)),
    ).resolves.toBe(0);

    await expect(
      db.$count(tables.tutorSharedAnswers, eq(tables.tutorSharedAnswers.stepId, step.id)),
    ).resolves.toBe(0);
  });

  it("sends a spoken screen's sentence and a word screen to their rows, and fixes the screen's own prompt", async () => {
    const { sentence, steps, word } = await languageLessonFixture();
    const vocabulary = steps.find((step) => step.kind === "vocabulary");
    const spoken = steps.find((step) => step.kind === "spokenAnswer");

    if (!vocabulary || !spoken) {
      throw new Error("Expected the language lesson's screens");
    }

    await signInProposer();

    const propose = (id: string, content: object) =>
      proposeContentFix({ changes: [setContent(id, content)], reason: "Typo." });

    await expect(
      propose(spoken.id, { ...(spoken.content as object), targetText: "How much is the rent" }),
    ).resolves.toMatchObject({ message: expect.stringContaining(sentence.id), status: "invalid" });

    await expect(propose(vocabulary.id, {})).resolves.toMatchObject({
      message: expect.stringContaining(word.id),
      status: "invalid",
    });

    const fix = await proposeFix({
      changes: [
        setContent(spoken.id, {
          ...(spoken.content as object),
          prompt: "Pergunte quanto custa o aluguel.",
        }),
      ],
      reason: "Clearer prompt.",
    });

    expect(fix.effects).toContainEqual({ id: spoken.id, kind: "questionChanged", model: "Step" });
  });
});

function mathScreen() {
  const screen = writtenTemperatureLesson().screens.find((entry) => entry.kind === "mathCheck");

  if (screen?.kind !== "mathCheck") {
    throw new Error("The temperature lesson has a calculation");
  }

  return screen;
}

function drawScreen(screen: ReturnType<typeof mathScreen>) {
  const converted = toStepContent(screen, { allowImage: false, language: "en" });

  if (!converted.ok || !converted.mathItem) {
    throw new Error("The calculation draws a screen");
  }

  const content = asStoredJson(converted.content) as object;
  const asked = toScreenQuestion(converted.mathItem);

  if (!asked) {
    throw new Error("The calculation has a question");
  }

  const item = asStoredJson(toStoredItem(asked).content) as object;

  return { content, item };
}

async function numericScreen() {
  const [lesson, skill] = await Promise.all([
    libraryLessonFixture({ contentStatus: "completed", language: "en" }),
    skillFixture(),
  ]);

  const drawn = drawScreen(mathScreen());
  const item = await itemFixture({ content: drawn.item, format: "numeric", skillId: skill.id });

  const step = await libraryStepFixture({
    content: drawn.content,
    itemId: item.id,
    kind: "check",
    lessonId: lesson.id,
    position: 0,
    skillId: skill.id,
  });

  return { drawn, item, lesson, step };
}

describe("numeric screens", () => {
  it("fixes a screen's numbers with its practice question in one fix", async () => {
    const { item, lesson, step } = await numericScreen();

    const [, companys] = await Promise.all([
      answerExplanationFixture({ itemId: item.id }),
      answerExplanationFixture({ itemId: item.id, model: COMPANY_WRITER }),
    ]);

    await signInProposer();

    const original = mathScreen();

    const corrected = {
      ...original,
      math: {
        ...original.math,
        answer: 2,
        variables: original.math.variables.map((variable) =>
          variable.name === "rise" ? { ...variable, value: 6 } : variable,
        ),
      },
    };

    const fixed = drawScreen(corrected);

    const fix = await proposeFix({
      changes: [
        setContent(step.id, fixed.content),
        { id: item.id, model: "Item", set: { content: fixed.item } },
      ],
      reason: "The rise in the question doesn't match the worked steps.",
    });

    expect(fix).toMatchObject({ unit: "lesson", unitId: lesson.id });

    expect(fix.effects).toStrictEqual(
      expect.arrayContaining([
        { id: step.id, kind: "answerKeyChanged", model: "Step" },
        { count: 1, itemId: item.id, kind: "itemExplanationsDeleted" },
      ]),
    );

    expect(fix.effects).not.toContainEqual(
      expect.objectContaining({ id: step.id, kind: "questionChanged" }),
    );

    const { key } = await signInStaffWithPasskey();
    await approve({ fixId: fix.id, key });

    await expect(
      db.query.steps.findFirst({ where: { id: step.id } }).then(foundRow),
    ).resolves.toMatchObject({ content: fixed.content });

    await expect(
      db.query.items.findFirst({ where: { id: item.id } }).then(foundRow),
    ).resolves.toMatchObject({ content: fixed.item, retiredAt: null });

    await expect(
      db.query.answerExplanations.findMany({ columns: { id: true }, where: { itemId: item.id } }),
    ).resolves.toStrictEqual([{ id: companys.id }]);
  });

  it("refuses the screen or its question changed alone, showing the screen the question draws", async () => {
    const { drawn, item, step } = await numericScreen();
    await signInProposer();

    const screenAlone = await proposeContentFix({
      changes: [setContent(step.id, { ...drawn.content, question: "How warm is it?" })],
      reason: "Shorter question.",
    });

    expect(screenAlone).toMatchObject({
      message: expect.stringContaining(`Item ${item.id}'s numeric question`),
      status: "invalid",
    });

    const original = mathScreen();
    const reworded = drawScreen({ ...original, question: `${original.question} Round it.` });

    const questionAlone = await proposeContentFix({
      changes: [{ id: item.id, model: "Item", set: { content: reworded.item } }],
      reason: "Ask for rounding.",
    });

    expect(questionAlone).toMatchObject({
      message: expect.stringContaining("Round it."),
      status: "invalid",
    });
  });

  it("refuses a question whose words and numbers change together", async () => {
    const { item, step } = await numericScreen();
    await signInProposer();

    const original = mathScreen();

    const both = drawScreen({
      ...original,
      math: { ...original.math, answer: 2, solution: "start + rise - 1" },
      question: `${original.question} Then it cooled a degree.`,
    });

    await expect(
      proposeContentFix({
        changes: [
          setContent(step.id, both.content),
          { id: item.id, model: "Item", set: { content: both.item } },
        ],
        reason: "A new question.",
      }),
    ).resolves.toMatchObject({
      message: expect.stringContaining("both what learners read"),
      status: "invalid",
    });
  });
});
