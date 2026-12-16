import { prisma } from "@zoonk/db";
import { holdScripts } from "@zoonk/e2e/hydration";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { isJsonObject } from "@zoonk/utils/json";
import { expect, test } from "./fixtures";
import { asPersona } from "./learn-personas";

const LANGUAGES = "Linguagens";
const FOREIGN = "Língua Estrangeira";
const ENGLISH = "Língua Inglesa";
const SPANISH = "Língua Espanhola";

async function loadPicks(goalId: string): Promise<unknown> {
  const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId } });
  return isJsonObject(plan.settings) ? (plan.settings.examChoices ?? []) : null;
}

function choiceBlueprintFixture() {
  const citation = { passage: "Língua Estrangeira (Inglês ou Espanhol)", sourceId: "notice" };

  const option = { choiceGroup: FOREIGN, citation, partOf: LANGUAGES, questions: 5, weight: null };

  return examBlueprintFixture({
    language: "pt",
    name: "ENEM",
    structure: {
      formats: [
        { citation, description: "Cinco alternativas", kind: "multipleChoice", options: 5 },
      ],
      mock: null,
      rules: [],
      subjects: [
        { citation, name: LANGUAGES, questions: 45, topics: ["Leitura"], weight: null },
        { ...option, name: ENGLISH, shortName: "Inglês", topics: ["Reading"] },
        { ...option, name: SPANISH, shortName: "Espanhol", topics: ["Lectura"] },
      ],
    },
  });
}

async function createChoiceGoal(userId: string) {
  const blueprint = await choiceBlueprintFixture();

  await prisma.examBlueprintWords.create({
    data: {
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
    },
  });

  const goal = await goalFixture({
    details: { answered: ["target"], examName: "ENEM" },
    examBlueprintId: blueprint.id,
    kind: "exam",
    title: "Passar no ENEM",
    userId,
  });

  await planFixture({ goalId: goal.id, phases: [] });
  return goal;
}

/** A second tap made just as the next question shows, which a slow phone delivers after its guard's 400 ms. */
async function tapLateAsSkipShows() {
  const skip = await new Promise<Element>((resolve) => {
    const find = () => {
      const buttons = [...document.querySelectorAll("button")];
      const button = buttons.find((item) => item.textContent?.trim() === "Skip");

      if (button) {
        observer.disconnect();
        resolve(button);
      }
    };

    const observer = new MutationObserver(find);
    observer.observe(document.body, { characterData: true, childList: true, subtree: true });
    find();
  });

  const pointer = { bubbles: true, cancelable: true, pointerType: "touch" };

  const tap = [
    new PointerEvent("pointerdown", pointer),
    new PointerEvent("pointerup", pointer),
    new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }),
  ];

  await new Promise((resolve) => {
    setTimeout(resolve, 500);
  });

  for (const event of tap) {
    skip.dispatchEvent(event);
  }
}

function touch(button: Element) {
  const pointer = { bubbles: true, cancelable: true, pointerType: "touch" };
  button.dispatchEvent(new PointerEvent("pointerdown", pointer));
  button.dispatchEvent(new PointerEvent("pointerup", pointer));
  button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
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

  await page.getByRole("button", { exact: true, name: "Continue" }).evaluate(touch);
  await saving.promise;

  await expect(page.getByRole("button", { exact: true, name: "Continue" })).toBeDisabled();

  await page.keyboard.press("1");

  await expect(page.locator('form[inert] [role="radio"][aria-checked="true"]')).toHaveCount(1);

  await expect(page.getByRole("button", { exact: true, name: "Continue" })).toHaveAttribute(
    "aria-busy",
    "true",
  );

  const lateTap = page.evaluate(tapLateAsSkipShows);
  release.resolve(null);
  await lateTap;

  await expect
    .poll(() => loadPicks(goal.id))
    .toStrictEqual([{ group: "Foreign language", subjects: ["Spanish language"] }]);

  await expect(
    page.getByRole("heading", { name: "Which subjects do you already know well?" }),
  ).toBeVisible();
});

test("a choice on Today leaves one Undo, which can be retried after a failed save", async ({
  browser,
}) => {
  await asPersona(browser, { persona: "exam" }, async ({ page, user }) => {
    const where = { goalId: user.goalId };
    const { settings } = await prisma.plan.findUniqueOrThrow({ where });

    await prisma.plan.update({
      data: { settings: { ...(isJsonObject(settings) ? settings : {}), examChoices: [] } },
      where,
    });

    await page.setViewportSize({ height: 844, width: 390 });
    const release = await holdScripts(page);
    await page.goto("/today", { waitUntil: "domcontentloaded" });

    const spanish = page.getByRole("button", { exact: true, name: "Espanhol" });
    await page.getByRole("button", { exact: true, name: "Choose" }).click();
    await release();
    await spanish.click();
    const undo = page.getByRole("button", { exact: true, name: "Undo" });

    const notice = page.getByRole("region", { name: "Exam choice" });

    await expect(undo).toHaveCount(1);
    await expect(notice).toBeFocused();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await page.route("**/today", (route) => route.abort(), { times: 1 });
    await undo.click();

    await expect(page.getByText("That didn’t save. Try again.")).toBeVisible();

    await expect(
      page.getByText(`${SPANISH} is in your plan.`).filter({ visible: true }),
    ).toBeVisible();

    await page.setViewportSize({ height: 900, width: 1440 });
    await undo.click();

    await expect(spanish).toBeVisible();
    await expect(notice).toBeFocused();
    await expect.poll(() => loadPicks(user.goalId)).toStrictEqual([]);
  });
});
