import { type BrowserContext, type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { sofaArrivedTorn } from "../../../packages/core/src/practice/ready/sofa-arrived-torn";
import { prisma } from "../../../packages/db/src/index";
import { openShop } from "./_test-utils/shop";
import { type CallPlan, fakeVoice } from "./fake-voice";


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


for (const [size, viewport] of Object.entries({ laptop: { height: 900, width: 1440 }, phone: { height: 844, width: 390 } })) {
  test(`pictures ${size}`, async ({ baseURL, browser, context, page }) => {
    await page.setViewportSize(viewport);
    const address = await openCall({ baseURL, browserContext: context, worker: await browser.newContext() });
    const voice = await fakeVoice(page, { ...PLAN, opening: sofaArrivedTorn.page.opening });
    const shot = (name: string) => page.screenshot({ path: `test-results/pictures/${size}-${name}.png` });
    await page.goto(address);
    await page.getByRole("button", { name: "Got it" }).click();
    await page.getByRole("button", { name: "Start call" }).waitFor();
    await shot("1-before");
    await page.getByRole("button", { name: "Start call" }).click();
    await page.getByText("Your driver just left me a sofa").waitFor();
    await shot("2-opening");
    await voice.say(ASK);
    await page.getByText("Well, it’s...").waitFor();
    await shot("3-her-first-words");
    await page.getByText("By Saturday. My mother’s turning eighty.").waitFor();
    await page.waitForTimeout(900);
    await shot("4-our-words");
    await voice.say(OFFER);
    await page.getByRole("button", { name: "Delete this practice" }).waitFor();
    await page.waitForTimeout(800);
    await shot("5-end");
    expect("pictures taken").toBe("so the artifact is kept");
  });
}
