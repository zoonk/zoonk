import { type BrowserContext, type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { sofaArrivedTorn } from "../../../packages/core/src/practice/ready/sofa-arrived-torn";
import { prisma } from "../../../packages/db/src/index";
import { openShop } from "./_test-utils/shop";
import { type CallPlan, fakeVoice } from "./fake-voice";

test.use({ viewport: { height: 844, width: 390 } });

const ASK = "I’m so sorry. When do you need it by?";
const OFFER = "The one on display can be there on Friday, for free.";

const PLAN: CallPlan = {
  heard: {
    [ASK]: { door: "By Saturday. My mother’s turning eighty.", goalsDone: [true, false, false] },
    [OFFER]: { door: "Okay. Friday, then. Bye.", goalsDone: [true, true, true], leaves: true },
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

  const { organizationId, userId } = await prisma.teamsPerson.findFirstOrThrow({
    where: { company: { address: company }, name: { startsWith: "Lena" } },
  });

  const {
    secrets: [secret],
    ...scene
  } = sofaArrivedTorn.page;

  const run = await prisma.practiceRun.create({
    data: {
      channel: "phone",
      lines: {
        create: {
          mood: 3,
          organizationId,
          position: 0,
          side: "other",
          userId: userId ?? "",
          words: scene.opening,
        },
      },
      mood: 3,
      organizationId,
      page: { isHard: false, language: "en", scene: { ...scene, ...secret } },
      userId: userId ?? "",
    },
  });

  return `/c/${company}/practice/run/${run.id}`;
}

async function startCall(page: Page, address: string): Promise<void> {
  await page.goto(address);
  await page.getByRole("button", { name: "Got it" }).click();
  await page.getByRole("button", { name: "Start call" }).click();
}

test("she answers at once, says the rest once our rules let her, and hangs up when it's settled", async ({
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

  const voice = await fakeVoice(page, { ...PLAN, opening: sofaArrivedTorn.page.opening });
  await startCall(page, address);

  await expect(page.getByText("Your driver just left me a sofa")).toBeVisible();

  await voice.say(ASK);

  await expect(
    page.getByText("Well, it’s... By Saturday. My mother’s turning eighty."),
  ).toBeVisible();

  await expect(page.getByRole("button", { name: /^Call goals/u })).toContainText("1/3");

  await voice.say(OFFER);

  await expect(page.getByText("On display, huh... Okay. Friday, then. Bye.")).toBeVisible();

  // She hung up by herself, and what comes next is how it went.
  await expect(page.getByRole("button", { name: "Delete this practice" })).toBeVisible();

  expect(voice.lines()).toStrictEqual([ASK, OFFER]);
});

test("a call that drops, or a phone that locks, loses nothing: they call again and go on", async ({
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

  const voice = await fakeVoice(page, { ...PLAN, opening: sofaArrivedTorn.page.opening });
  await startCall(page, address);

  await expect(page.getByText("Your driver just left me a sofa")).toBeVisible();

  await voice.say(ASK);

  await expect(page.getByText("My mother’s turning eighty.")).toBeVisible();

  await voice.drop();

  await expect(page.getByRole("heading", { name: "The call dropped" })).toBeVisible();

  await page.getByRole("button", { name: "Call again" }).click();

  await expect(page.getByText("My mother’s turning eighty.")).toBeVisible();
  await expect(page.getByText("So. Where were we?")).toBeVisible();

  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });

  await expect(page.getByRole("heading", { name: "The call dropped" })).toBeVisible();

  // Leaving it there still shows how it went.
  await page.getByRole("button", { name: "Leave call" }).click();

  await expect(page.getByRole("button", { name: "Delete this practice" })).toBeVisible();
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

  await expect(page.getByRole("button", { name: /^Call goals/u })).toContainText("1/3");

  expect(voice.lines()).toStrictEqual([ASK]);
});
