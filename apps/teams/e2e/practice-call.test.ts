import { type Browser, type BrowserContext, type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { sofaArrivedTorn } from "../../../packages/core/src/practice/ready/sofa-arrived-torn";
import { db, foundRow, tables } from "../../../packages/db/src/index";
import { openShop } from "./_test-utils/shop";
import { type CallPlan, fakeVoice } from "./fake-voice";

test.use({ viewport: { height: 844, width: 390 } });

const ASK = "I’m so sorry. When do you need it by?";
const OFFER = "The one on display can be there on Friday, for free.";

const PLAN: CallPlan = {
  heard: {
    [ASK]: { door: "By Saturday. My mother’s turning eighty.", mood: "listening" },
    [OFFER]: { door: "Okay. Friday, then. Bye.", leaves: true, mood: "warm" },
  },
  starts: { [ASK]: "Well, it’s...", [OFFER]: "On display, huh..." },
};

/** A practice by phone somebody just started: starting one takes a plan and a voice, which this has neither of. */
async function openCall({
  baseURL,
  browserContext,
  worker,
}: {
  baseURL: string | undefined;
  browserContext: BrowserContext;
  worker: BrowserContext;
}): Promise<string> {
  const { company } = await openShop({ baseURL, lead: browserContext, worker });

  const { organizationId, userId } = foundRow(
    await db.query.teamsPeople.findFirst({
      where: { company: { address: company }, name: { like: "Lena%" } },
    }),
  );

  const {
    secrets: [secret],
    ...scene
  } = sofaArrivedTorn.page;

  const whose = { organizationId, userId: userId ?? "" };

  const run = foundRow(
    await db
      .insert(tables.practiceRuns)
      .values({
        ...whose,
        channel: "phone",
        mood: 3,
        page: { isHard: false, language: "en", scene: { ...scene, ...secret } },
      })
      .returning(),
  );

  await db
    .insert(tables.practiceLines)
    .values({ ...whose, mood: 3, position: 0, runId: run.id, side: "other", words: scene.opening });

  return `/c/${company}/practice/run/${run.id}`;
}

async function startCall(page: Page, address: string): Promise<void> {
  await page.goto(address);
  await page.getByRole("button", { name: "Got it" }).click();
  await page.getByRole("button", { name: "Call Diane" }).click();
}

async function callAndAsk({
  baseURL,
  browser,
  context,
  page,
}: {
  baseURL: string | undefined;
  browser: Browser;
  context: BrowserContext;
  page: Page;
}) {
  const address = await openCall({
    baseURL,
    browserContext: context,
    worker: await browser.newContext(),
  });

  const voice = await fakeVoice(page, { ...PLAN, opening: sofaArrivedTorn.page.opening });
  await startCall(page, address);
  await page.getByRole("button", { name: "Captions" }).click();

  await expect(page.getByText("Your driver just left me a sofa")).toBeVisible();

  await voice.say(ASK);
  return voice;
}

test("she answers at once, says the rest once our rules let her, and hangs up when it's settled", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const voice = await callAndAsk({ baseURL, browser, context, page });

  await expect(
    page.getByText("Well, it’s... By Saturday. My mother’s turning eighty."),
  ).toBeVisible();

  await expect(page.getByText("Diane looks calm")).toBeAttached();

  await voice.say(OFFER);

  await expect(page.getByText("On display, huh... Okay. Friday, then. Bye.")).toBeVisible();

  await expect(page.getByRole("link", { name: "Done" })).toBeVisible();

  expect(voice.lines()).toStrictEqual([ASK, OFFER]);
  expect(voice.woken()).toBe(2);
});

test("a call that drops, or a phone that locks, loses nothing: they call again and go on", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const voice = await callAndAsk({ baseURL, browser, context, page });

  await expect(page.getByText("My mother’s turning eighty.")).toBeVisible();

  await voice.drop();

  await expect(page.getByText("The call dropped")).toBeVisible();

  await page.getByRole("button", { name: "Call again" }).click();
  await page.getByRole("button", { name: "Captions" }).click();

  await expect(page.getByText("My mother’s turning eighty.")).toBeVisible();
  await expect(page.getByText("So. Where were we?")).toBeVisible();

  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });

  await expect(page.getByText("The call dropped")).toBeVisible();

  await page.getByRole("button", { name: "Leave call" }).click();

  await expect(page.getByRole("link", { name: "Done" })).toBeVisible();
});

test("without a microphone they're told what to do, and can type on the same call", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const address = await openCall({
    baseURL,
    browserContext: context,
    worker: await browser.newContext(),
  });

  const voice = await fakeVoice(page, {
    ...PLAN,
    isMicrophoneBlocked: true,
    opening: sofaArrivedTorn.page.opening,
  });

  await startCall(page, address);

  await expect(page.getByText("Your microphone is off")).toBeVisible();

  await page.getByRole("button", { name: "Type instead" }).click();
  await page.getByRole("textbox").fill(ASK);
  await page.keyboard.press("Enter");

  await expect(page.getByText("My mother’s turning eighty.")).toBeVisible();

  expect(voice.lines()).toStrictEqual([ASK]);
});
