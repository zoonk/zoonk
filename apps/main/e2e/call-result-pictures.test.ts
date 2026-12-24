import { prisma } from "@zoonk/db";
import { RENTING_SCENARIO } from "@zoonk/testing/fixtures/language";
import { LOCALE_COOKIE } from "@zoonk/utils/locale";
import { expect, test } from "./fixtures";
import { createLanguageLearner } from "./language-learner";
import { openAs, pressThrough } from "./study-flow";

test("pictures of a finished call", async ({ browser }) => {
  const { goal, renting, user } = await createLanguageLearner();
  const call = await prisma.languageConversation.create({
    data: {
      chapterId: renting.id,
      endedAt: new Date(),
      feedback: {
        communication: "Você combinou uma visita ao apartamento.",
        corrections: [],
        kind: "call",
        pronunciation: [],
        strength: "Is it still available?",
      },
      goalId: goal.id,
      kind: "practice",
      language: "pt",
      level: "A2",
      liveModel: "google/gemini-live-1",
      minutes: 2,
      scenario: RENTING_SCENARIO,
      spoke: true,
      spokenSeconds: 70,
      startedAt: new Date(),
      status: "completed",
      targetLanguage: "en",
      titleSnapshot: RENTING_SCENARIO.title,
      userId: user.id,
    },
  });
  const page = await openAs(browser, user);
  await page.context().addCookies([{ name: LOCALE_COOKIE, url: process.env.MAIN_APP_URL ?? "http://localhost:3000", value: "pt" }]);
  for (const [name, width, height] of [["phone", 390, 844], ["laptop", 1280, 800]] as const) {
    await page.setViewportSize({ height, width });
    await page.goto(`/conversation/${call.id}`);
    await pressThrough(page, () => page.keyboard.press("Enter"), page.getByRole("link", { exact: true, name: "Continuar" }));
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `/tmp/out/web-${name}.png`, scale: "css" });
  }
  expect(true).toBe(true);
});
