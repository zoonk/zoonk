import { db, eq, foundRow, tables } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import {
  answerExplanationFixture,
  libraryStepFixture,
} from "@zoonk/testing/fixtures/library-steps";
import {
  choiceItemContent,
  itemFixture,
  itemSetFixture,
  skillFixture,
} from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { generatedProvenance } from "../_test-utils/generated-provenance";
import { mockSession } from "../_test-utils/mock-session";
import { pickInBlock } from "../_test-utils/shown-choice";
import { signInStaffWithPasskey } from "../_test-utils/staff-approval";
import { typedGrade } from "../lesson-player/_test-utils/typed-grade";
import { answerStudyQuestion } from "../sessions/answer-study-question";
import { toBlockPayload } from "../sessions/block-payload";
import {
  applyChanges,
  approve,
  proposeFix,
  question,
  revertFix,
  signInProposer,
} from "./_test-utils/content-fix-steps";
import { proposeContentFix } from "./propose-content-fix";

const choice = choiceItemContent("Which rule applies here?");
const [right, wrong, ...distractors] = choice.options;

if (!right || !wrong) {
  throw new Error("Expected two options");
}

const reworded = {
  ...choice,
  options: [
    { ...right, text: "The rule as stated" },
    { ...wrong, reason: "That reverses the rule." },
    ...distractors,
  ],
  question: "Which rule applies in this case?",
};

const trueFalse = {
  context: null,
  image: null,
  isTrue: true,
  misconception: null,
  reason: "Water boils at 100 °C at sea level.",
  statement: "Water boils at 100 °C at sea level.",
  visual: null,
};

const typed = {
  acceptedAnswers: ["Paris"],
  context: null,
  image: null,
  keyPoints: ["Names the capital of France"],
  question: "What is the capital of France?",
  sampleAnswer: "Paris",
  visual: null,
};

function setContent(id: string, content: unknown) {
  return { changes: [{ id, model: "Item", set: { content } }], reason: "Clearer wording." };
}

function replaceContent(id: string, content: unknown) {
  return { changes: [{ id, model: "Item", replace: { content } }], reason: "The key was wrong." };
}

async function bankItem(attrs: Partial<Parameters<typeof itemFixture>[0]> = {}) {
  const skill = await skillFixture();
  return itemFixture({ content: choice, skillId: skill.id, ...attrs });
}

describe("fixing a practice question's words in place", () => {
  it("rewrites a choice question and deletes the explanations written from its old words", async () => {
    const item = await bankItem();
    await answerExplanationFixture({ itemId: item.id });

    const { fix } = await applyChanges(setContent(item.id, reworded).changes);

    expect(fix).toMatchObject({
      changes: [{ fields: [{ after: reworded, before: choice, field: "content" }], op: "set" }],
      effects: [{ count: 1, itemId: item.id, kind: "itemExplanationsDeleted" }],
      unit: "item",
    });

    await expect(
      db.query.items.findFirst({ where: { id: item.id } }).then(foundRow),
    ).resolves.toMatchObject({ content: reworded, retiredAt: null });

    await expect(
      db.$count(tables.answerExplanations, eq(tables.answerExplanations.itemId, item.id)),
    ).resolves.toBe(0);

    await signInProposer();
    const revert = await revertFix({ fixId: fix.id, reason: "The old words were clearer." });
    const approver = await signInStaffWithPasskey();

    await expect(
      approve({ fixId: revert.status === "proposed" ? revert.fix.id : "", key: approver.key }),
    ).resolves.toMatchObject({ fix: { status: "applied" } });

    await expect(
      db.query.items.findFirst({ where: { id: item.id } }).then(foundRow),
    ).resolves.toMatchObject({ content: choice });
  });

  it.each([
    [
      "which option is right",
      {
        ...choice,
        options: [
          { ...right, isCorrect: false },
          { ...wrong, isCorrect: true },
        ],
      },
    ],
    ["how many to pick", { ...choice, select: 2 }],
    ["its picture", { ...choice, image: { alt: "A sign", prompt: "A road sign" } }],
  ])("refuses changing %s in place and names replace", async (_, content) => {
    const item = await bankItem();
    await signInProposer();

    await expect(proposeContentFix(setContent(item.id, content))).resolves.toMatchObject({
      message: expect.stringContaining("replace: { content }"),
      status: "invalid",
    });
  });

  it("refuses flipping a true-or-false key in place", async () => {
    const item = await bankItem({ content: trueFalse, format: "trueFalse" });
    await signInProposer();

    await expect(
      proposeContentFix(setContent(item.id, { ...trueFalse, isTrue: false })),
    ).resolves.toMatchObject({
      message: expect.stringContaining("replace: { content }"),
      status: "invalid",
    });
  });

  it("refuses a question graded by its words and points to replace", async () => {
    const item = await bankItem({ content: typed, format: "typed" });
    await signInProposer();

    await expect(
      proposeContentFix(
        setContent(item.id, { ...typed, question: "Which city is France's capital?" }),
      ),
    ).resolves.toMatchObject({
      message: expect.stringContaining("graded by its words"),
      status: "invalid",
    });
  });
});

describe("questions a fix can't change on their own", () => {
  it.each(["set", "replace"] as const)(
    "refuses %s on private, retired, set and screen questions",
    async (operation) => {
      const [privateSkill, set, lesson] = await Promise.all([
        skillFixture({ visibility: "private" }),
        itemSetFixture(),
        libraryLessonFixture({ contentStatus: "completed" }),
      ]);

      const [privateItem, retired, inSet, onScreen] = await Promise.all([
        itemFixture({ content: choice, skillId: privateSkill.id }),
        bankItem({ retiredAt: new Date() }),
        bankItem({ setId: set.id }),
        bankItem(),
      ]);

      await libraryStepFixture({
        content: question,
        itemId: onScreen.id,
        kind: "check",
        lessonId: lesson.id,
      });

      await signInProposer();

      const change = operation === "set" ? setContent : replaceContent;

      const results = await Promise.all(
        [privateItem, retired, inSet, onScreen].map((item) =>
          proposeContentFix(change(item.id, reworded)),
        ),
      );

      expect(results.map((result) => result.status === "invalid" && result.message)).toStrictEqual([
        expect.stringContaining("Private content"),
        expect.stringContaining("is retired"),
        expect.stringContaining("changes with its set"),
        expect.stringContaining("Fix the lesson screen"),
      ]);
    },
  );
});

describe("replacing a practice question", () => {
  it("retires the question and asks a copy whose id was chosen at proposal", async () => {
    const blueprint = await examBlueprintFixture();

    const item = await bankItem({
      content: typed,
      difficulty: 0.4,
      examBlueprintId: blueprint.id,
      field: "medicine",
      format: "typed",
    });

    const corrected = { ...typed, acceptedAnswers: ["Paris", "Paris, France"] };

    await signInProposer();
    const fix = await proposeFix(replaceContent(item.id, corrected));
    const [change] = fix.changes;
    const replacementId = change?.op === "replace" ? change.replacementId : "";

    expect(fix.effects).toStrictEqual([{ itemId: item.id, kind: "itemReplaced", replacementId }]);
    await expect(db.$count(tables.items, eq(tables.items.id, replacementId))).resolves.toBe(0);

    const approver = await signInStaffWithPasskey();

    await expect(approve({ fixId: fix.id, key: approver.key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    const [original, replacement] = await Promise.all([
      db.query.items.findFirst({ where: { id: item.id } }).then(foundRow),
      db.query.items.findFirst({ where: { id: replacementId } }).then(foundRow),
    ]);

    expect(original).toMatchObject({ content: typed, retiredAt: expect.any(Date) });

    expect(replacement).toMatchObject({
      content: corrected,
      difficulty: 0.4,
      examBlueprintId: blueprint.id,
      field: "medicine",
      format: "typed",
      language: item.language,
      retiredAt: null,
      runId: fix.id,
      skillId: item.skillId,
    });
  });

  it("keeps grading a learner's open session by the question it already holds", async () => {
    const item = await bankItem();
    const learner = await userFixture();

    const session = await studySessionFixture({ userId: learner.id });

    const block = await studySessionBlockFixture({
      kind: "practice",
      payload: toBlockPayload({ itemIds: [item.id] }),
      sessionId: session.id,
      startedAt: new Date(),
      status: "active",
    });

    const movedKey = {
      ...choice,
      options: [
        { ...right, isCorrect: false, misconception: "Reads the rule too broadly" },
        { ...wrong, isCorrect: true, misconception: null },
      ],
    };

    await applyChanges(replaceContent(item.id, movedKey).changes);
    mockSession(learner.id);

    await expect(
      answerStudyQuestion({
        blockId: block.id,
        input: {
          answer: pickInBlock({ blockId: block.id, item }),
          durationMs: 4000,
          itemId: item.id,
        },
        sessionId: session.id,
      }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(
      db.query.attempts
        .findFirst({ where: { itemId: item.id, userId: learner.id } })
        .then(foundRow),
    ).resolves.toMatchObject({ isCorrect: true });
  });

  it("reverts by asking the original again, and refuses once another fix replaced the copy", async () => {
    const item = await bankItem({ content: typed, format: "typed" });
    const corrected = { ...typed, sampleAnswer: "Paris is the capital." };
    const { fix } = await applyChanges(replaceContent(item.id, corrected).changes);
    const [change] = fix.changes;
    const replacementId = change?.op === "replace" ? change.replacementId : "";

    await signInProposer();
    const revert = await revertFix({ fixId: fix.id, reason: "The old question was fine." });

    expect(revert).toMatchObject({
      fix: {
        changes: [{ id: item.id, model: "Item", op: "restore", retires: replacementId }],
        effects: [
          { itemId: item.id, kind: "itemRestored" },
          { itemId: replacementId, kind: "itemRetired" },
        ],
      },
      status: "proposed",
    });

    await applyChanges(
      replaceContent(replacementId, { ...corrected, sampleAnswer: "It's Paris." }).changes,
    );

    const approver = await signInStaffWithPasskey();

    await expect(
      approve({ fixId: revert.status === "proposed" ? revert.fix.id : "", key: approver.key }),
    ).resolves.toMatchObject({ fix: { status: "stale" } });

    await expect(
      db.query.items
        .findFirst({ columns: { retiredAt: true }, where: { id: item.id } })
        .then(foundRow),
    ).resolves.toStrictEqual({ retiredAt: expect.any(Date) });

    await signInProposer();

    await expect(revertFix({ fixId: fix.id, reason: "Undo again." })).resolves.toMatchObject({
      message: expect.stringContaining("left practice"),
      status: "invalid",
    });
  });
});

describe("deleting a saved grade", () => {
  it("removes one wrong grade, leaves the question's others and can't be undone", async () => {
    const item = await bankItem({ content: typed, format: "typed", retiredAt: new Date() });

    const [wrongGrade, kept] = await db
      .insert(tables.sharedGrades)
      .values(
        ["paris, france", "lyon"].map((answer) => ({
          answer,
          grade: typedGrade({ feedback: "Not that city.", isCorrect: false, score: 0 }).data,
          itemId: item.id,
          questionHash: "test",
          ...generatedProvenance({ generatedAt: new Date() }),
        })),
      )
      .returning({ id: tables.sharedGrades.id });

    const { fix } = await applyChanges([
      { forget: true, id: wrongGrade?.id, model: "SharedGrade" },
    ]);

    await expect(
      db.query.sharedGrades.findMany({ columns: { id: true }, where: { itemId: item.id } }),
    ).resolves.toStrictEqual([kept]);

    expect(fix).toMatchObject({
      changes: [
        { deleted: { answer: "paris, france", feedback: "Not that city.", isCorrect: false } },
      ],
    });

    await signInProposer();

    await expect(revertFix({ fixId: fix.id, reason: "Undo." })).resolves.toMatchObject({
      status: "invalid",
    });
  });
});
