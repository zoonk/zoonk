import { db, eq, foundRow, tables } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { describe, expect, it } from "vitest";
import { makeCurriculum } from "../schools/_test-utils/followed-items";
import { writePlan } from "../schools/_test-utils/written-item";
import { changeSharedLibrary } from "../schools/access/shared-library";
import { listItemLessons } from "../schools/library/item-lessons";
import { listItemNames, listItemPlans } from "../schools/library/shared-items";
import { listItemTasks } from "../schools/library/shared-tasks";
import { storeWritingTask } from "../schools/library/store-writing-task";
import {
  approve,
  proposeFix,
  revertFix,
  signInApprover,
  signInProposer,
} from "./_test-utils/content-fix-steps";
import { proposeContentFix } from "./propose-content-fix";

async function applyFix(changes: object[]) {
  await signInProposer();
  const fix = await proposeFix({ changes, reason: "A teacher said so." });
  const { key } = await signInApprover();
  await approve({ fixId: fix.id, key });
  return fix.id;
}

async function undo(fixId: string) {
  await signInProposer();
  const reverted = await revertFix({ fixId, reason: "It was right." });

  if (reverted.status !== "proposed") {
    throw new Error(`Expected an undo, got ${JSON.stringify(reverted)}`);
  }

  const { key } = await signInApprover();
  await approve({ fixId: reverted.fix.id, key });
}

describe("fixing what schools get", () => {
  it("changes an official item's short title for every school, and back", async () => {
    const { itemIds } = await makeCurriculum({ items: 1 });
    const [id = ""] = itemIds;

    const readTitles = async () => {
      const names = await listItemNames([id]);
      return names.map(({ title }) => title);
    };

    const fixId = await applyFix([{ id, model: "CurriculumItem", set: { shortTitle: "Clearer" } }]);

    await expect(readTitles()).resolves.toStrictEqual(["Clearer"]);

    await undo(fixId);

    await expect(readTitles()).resolves.toStrictEqual(["Item 1"]);
  });

  it("stops offering a lesson that doesn't teach the item, and offers it again after an undo", async () => {
    const { itemIds } = await makeCurriculum({ items: 1 });
    const [itemId = ""] = itemIds;
    const { lesson } = await playableLessonFixture({ steps: ["explanation", "check"] });

    const { id } = await changeSharedLibrary((client) =>
      client
        .insert(tables.curriculumItemLessons)
        .values({
          checkedAt: new Date(),
          checkedBy: "test",
          itemId,
          lessonId: lesson.id,
          schoolId: SHARED_LIBRARY,
        })
        .returning()
        .then(foundRow),
    );

    const readLessons = async () => {
      const lessons = await listItemLessons(itemId);
      return lessons.map((one) => one.id);
    };

    await expect(readLessons()).resolves.toStrictEqual([lesson.id]);

    const fixId = await applyFix([{ id, model: "CurriculumItemLesson", setTeaches: false }]);

    await expect(readLessons()).resolves.toStrictEqual([]);
    await expect(db.$count(tables.lessons, eq(tables.lessons.id, lesson.id))).resolves.toBe(1);

    await undo(fixId);

    await expect(readLessons()).resolves.toStrictEqual([lesson.id]);
  });

  it("puts wrong words in a class right as a new version, and keeps the one classes have", async () => {
    const { itemIds } = await makeCurriculum({ items: 1 });
    const [itemId = ""] = itemIds;
    const id = await writePlan({ itemId });

    const readGoals = async () => {
      const plans = await listItemPlans(itemId);
      return plans.map(({ content }) => content.plan.goal);
    };

    const [goal = ""] = await readGoals();

    const fixId = await applyFix([
      { correct: { from: goal, to: "Say which is smaller." }, id, model: "TeachingPlan" },
    ]);

    await expect(readGoals()).resolves.toStrictEqual(["Say which is smaller.", goal]);

    await undo(fixId);

    await expect(readGoals()).resolves.toStrictEqual([goal, "Say which is smaller.", goal]);
  });

  it("puts wrong words in something to write right, and never an author's own", async () => {
    const { itemIds } = await makeCurriculum({ isWriting: true, items: 1 });
    const [itemId = ""] = itemIds;
    const said = "The crow found four pitchers.";
    const text = { author: null, source: null, text: said, textId: null, title: "Our crow" };

    await storeWritingTask({
      itemId,
      task: {
        findings: [],
        fixes: 0,
        kind: "story",
        language: "en",
        models: ["test"],
        request: "Tell it from where it stops.",
        stage: "youngTeens",
        status: "ready",
        texts: [text, { ...text, author: "Aesop", textId: "fable", title: "His crow" }],
        title: "After the pitcher",
      },
    });

    const [task] = await listItemTasks(itemId);
    const swap = { from: "four pitchers", to: "one pitcher" };

    await applyFix([{ correct: swap, id: task?.id, model: "WritingTask" }]);

    const readTexts = async () => {
      const [newest] = await listItemTasks(itemId);
      return newest?.content.texts.map((one) => one.text);
    };

    await expect(readTexts()).resolves.toStrictEqual(["The crow found one pitcher.", said]);
  });

  it("refuses words the newest class doesn't say", async () => {
    const { itemIds } = await makeCurriculum({ items: 1 });
    const id = await writePlan({ itemId: itemIds[0] ?? "" });
    await signInProposer();

    const result = await proposeContentFix({
      changes: [{ correct: { from: "Nobody says this", to: "x" }, id, model: "TeachingPlan" }],
      reason: "A teacher said so.",
    });

    expect(result.status).toBe("invalid");
  });
});
