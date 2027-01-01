import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { holdScripts } from "@zoonk/e2e/hydration";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { isJsonObject } from "@zoonk/utils/json";
import { blueprintStructure } from "../../../packages/core/src/library/exams/_test-utils/exam-structure";
import { expect, test } from "./fixtures";
import { followRun } from "./generation-run";
import { createTap, deliverTap } from "./late-tap";
import { asPersona } from "./learn-personas";
import { ANSWERED, createMappedGoal, findExamWithChoice } from "./onboarding-fixtures";

const LANGUAGES = "Linguagens";
const FOREIGN = "Língua Estrangeira";
const ENGLISH = "Língua Inglesa";
const SPANISH = "Língua Espanhola";

async function loadPicks(goalId: string): Promise<unknown> {
  const plan = foundRow(await db.query.plans.findFirst({ where: { goalId } }));
  return isJsonObject(plan.settings) ? (plan.settings.examChoices ?? []) : null;
}

function choiceBlueprintFixture() {
  const citation = { passage: "Língua Estrangeira (Inglês ou Espanhol)", sourceId: "notice" };

  const option = { choiceGroup: FOREIGN, citation, partOf: LANGUAGES, questions: 5, weight: null };

  return examBlueprintFixture({
    language: "pt",
    name: "ENEM",
    structure: blueprintStructure({
      formats: [
        { citation, description: "Cinco alternativas", kind: "multipleChoice", options: 5 },
      ],
      subjects: [
        { citation, name: LANGUAGES, questions: 45, topics: ["Leitura"], weight: null },
        { ...option, name: ENGLISH, shortName: "Inglês", topics: ["Reading"] },
        { ...option, name: SPANISH, shortName: "Espanhol", topics: ["Lectura"] },
      ],
    }),
  });
}

async function createChoiceGoal(userId: string) {
  const blueprint = await choiceBlueprintFixture();

  await db.insert(tables.examBlueprintWords).values({
    examBlueprintId: blueprint.id,
    language: "en",
    wordedAt: new Date(),
    words: Object.fromEntries([
      [ENGLISH, "English language"],
      [FOREIGN, "Foreign language"],
      [LANGUAGES, "Languages"],
      [SPANISH, "Spanish language"],
      ["Cinco alternativas", "Five options"],
      ["ENEM", "ENEM"],
      ["Espanhol", "Spanish"],
      ["Inglês", "English"],
      ["Lectura", "Reading"],
      ["Leitura", "Reading comprehension"],
      ["Reading", "Reading"],
    ]),
  });

  const goal = await goalFixture({
    details: { answered: ["buddy", "target"], examName: "ENEM" },
    examBlueprintId: blueprint.id,
    kind: "exam",
    title: "Passar no ENEM",
    userId,
  });

  await planFixture({ goalId: goal.id });
  return goal;
}

test("a new exam goal asks which option the learner takes, saves it for the plan and goes on", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const goal = await createChoiceGoal(noProgressUser.id);

  await page.goto(`/start/${goal.id}`);

  const options = page.getByRole("radiogroup", { name: "Foreign language" });
  const spanish = options.getByRole("radio", { name: /Spanish/u });
  const release = Promise.withResolvers<null>();
  const saving = Promise.withResolvers<null>();

  await page.route(`**/v1/goals/${goal.id}/onboarding/answers`, async (route) => {
    saving.resolve(null);
    await release.promise;
    await route.continue();
  });

  await spanish.click();

  await expect(spanish).toBeChecked();
  await expect(page.getByRole("button", { exact: true, name: "Continue" })).toBeEnabled();

  await page
    .getByRole("button", { exact: true, name: "Continue" })
    .evaluate(deliverTap, { afterMs: 0, tap: await page.evaluateHandle(createTap) });

  await saving.promise;

  await expect(page.getByRole("button", { exact: true, name: "Continue" })).toBeDisabled();

  await page.keyboard.press("1");

  await expect(page.locator('form[inert] [role="radio"][aria-checked="true"]')).toHaveCount(1);

  await expect(page.getByRole("button", { exact: true, name: "Continue" })).toHaveAttribute(
    "aria-busy",
    "true",
  );

  // A slow phone can deliver a tap made during the save long after the next question shows.
  const secondTap = await page.evaluateHandle(createTap);
  release.resolve(null);

  await page
    .getByRole("button", { exact: true, name: "Skip" })
    .evaluate(deliverTap, { afterMs: 500, tap: secondTap });

  await expect
    .poll(() => loadPicks(goal.id))
    .toStrictEqual([{ group: "Foreign language", subjects: ["Spanish language"] }]);

  await expect(
    page.getByRole("heading", { name: "Which subjects do you already know well?" }),
  ).toBeVisible();
});

async function finishedLessonFixture(userId: string) {
  const { lesson } = await playableLessonFixture({ steps: ["check"] });
  await learningEventFixture({ contentIds: { lessonId: lesson.id }, userId });
  return lesson.id;
}

async function setNoticeWait(goalId: string, noticeWaitUntil: Date | null) {
  await db.update(tables.plans).set({ noticeWaitUntil }).where(eq(tables.plans.goalId, goalId));
}

for (const { finished, when } of [
  { finished: false, when: "for lesson 1" },
  { finished: true, when: "for the plan after lesson 1" },
]) {
  test(`a choice research finds while the learner waits ${when} is asked with its options`, async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const goal = await createMappedGoal(noProgressUser.id);

    await db
      .update(tables.goals)
      .set({
        details: { answered: [...ANSWERED, "placement", "target"], examName: "FE" },
        generationRunId: goal.id,
        kind: "exam",
        openingLessonId: finished ? await finishedLessonFixture(noProgressUser.id) : null,
        title: "Pass the FE exam",
      })
      .where(eq(tables.goals.id, goal.id));

    await setNoticeWait(goal.id, new Date(Date.now() + 30 * 60_000));

    await followRun({
      events: [{ status: "completed", step: "createPlan" }],
      page,
      runId: goal.id,
      status: "completed",
    });

    await page.goto(`/start/${goal.id}`);

    await expect(page.getByText("Reading the exam’s official documents")).toBeVisible();

    await findExamWithChoice(goal.id);
    await setNoticeWait(goal.id, null);

    await page.getByRole("radio", { name: "Mechanical" }).click();

    await expect(page.getByRole("button", { exact: true, name: "Decide later" })).toBeHidden();

    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    await expect
      .poll(() => loadPicks(goal.id))
      .toStrictEqual([{ group: "Discipline", subjects: ["Mechanical"] }]);
  });
}

test("a choice on Learn leaves one Undo, which can be retried after a failed save", async ({
  browser,
}) => {
  await asPersona(browser, { persona: "exam" }, async ({ page, user }) => {
    const where = { goalId: user.goalId } satisfies Filter<"plans">;
    const { settings } = foundRow(await db.query.plans.findFirst({ where }));

    await db
      .update(tables.plans)
      .set({ settings: { ...(isJsonObject(settings) ? settings : {}), examChoices: [] } })
      .where(matching.plans(where));

    await page.setViewportSize({ height: 844, width: 390 });
    const release = await holdScripts(page);
    await page.goto("/learn", { waitUntil: "domcontentloaded" });

    const spanish = page.getByRole("button", { exact: true, name: "Espanhol" });
    await page.getByRole("button", { exact: true, name: "Choose" }).click();
    await release();
    await spanish.click();
    const undo = page.getByRole("button", { exact: true, name: "Undo" });

    const notice = page.getByRole("region", { name: "Exam choice" });

    await expect(undo).toHaveCount(1);
    await expect(notice).toBeFocused();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await page.route("**/learn", (route) => route.abort(), { times: 1 });
    await undo.click();

    await expect(page.getByText("That didn’t save. Try again.")).toBeVisible();

    await expect(
      page.getByText(`${SPANISH} is in your plan.`).filter({ visible: true }),
    ).toBeVisible();

    await page.setViewportSize({ height: 900, width: 1440 });
    await undo.click();

    await expect(page.getByRole("button", { exact: true, name: "Choose" })).toBeVisible();
    await expect(notice).toBeFocused();
    await expect.poll(() => loadPicks(user.goalId)).toStrictEqual([]);
  });
});
