import { type Request } from "@playwright/test";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { REFUSE_LIVE_ZOONK_ARG } from "@zoonk/testing/live-zoonk";
import { type Page, expect, test } from "./fixtures";

/** Chromium's fake microphone records without a device or a permission prompt. */
test.use({
  launchOptions: {
    args: [
      REFUSE_LIVE_ZOONK_ARG,
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  },
});

const SPOKEN_ANSWERS_URL = "**/v1/steps/*/spoken-answers";

const TARGET_WORDS = ["The", "electron", "is", "a", "cloud"];

const GRADE = {
  attemptId: crypto.randomUUID(),
  disputeId: null,
  explanation: null,
  isCorrect: false,
  score: 0.8,
  transcript: "The electron is a crowd",
  words: TARGET_WORDS.map((text) =>
    text === "cloud"
      ? { heard: "crowd", status: "different", text }
      : { heard: null, status: "correct", text },
  ),
  wordsToPractice: [],
};

const NO_SPEECH = {
  json: {
    error: {
      code: "NO_SPEECH",
      message: "We couldn't hear any words. Try again, or type your answer.",
    },
  },
  status: 422,
};

async function sayIt(page: Page) {
  await page.getByRole("button", { name: "Record" }).click();

  await expect(page.getByText("Speak now", { exact: true })).toBeVisible();

  // The clock is kept out of the button's name, so it's read from its text.
  const stop = page.getByRole("button", { name: /^Stop/u });

  await expect(stop).toHaveText(/\d+:(?:0[1-9]|[1-5]\d)/u);

  await stop.click();
}

test.describe("A spoken answer", () => {
  test("goes to the API with the learner's token, asks again when no words were heard, then shows what was heard", async ({
    browser,
    noProgressUser,
  }) => {
    const [{ lesson }, context] = await Promise.all([
      playableLessonFixture({ steps: ["spokenAnswer", "summary"] }),
      browser.newContext({
        permissions: ["microphone"],
        storageState: noProgressUser.storageState,
      }),
    ]);

    const page = await context.newPage();
    const sent: Request[] = [];

    await page.route(SPOKEN_ANSWERS_URL, async (route) => {
      sent.push(route.request());
      await route.fulfill(sent.length === 1 ? NO_SPEECH : { json: GRADE, status: 200 });
    });

    try {
      await page.goto(`/learn/${lesson.id}`);

      await sayIt(page);

      await expect(page.getByText("We couldn’t hear any words. Try again.")).toBeVisible();

      await sayIt(page);

      await expect(page.getByText("What we heard")).toBeVisible();

      const [request] = sent;
      const body = request?.postData() ?? "";

      expect(sent).toHaveLength(2);
      expect(request?.headers().authorization).toMatch(/^Bearer /u);

      const attemptIds = sent.map(
        (take) =>
          take.postData()?.match(/name="attemptId"\r\n\r\n(?<id>[\da-f-]{36})/u)?.groups?.id,
      );

      expect(attemptIds).not.toContain(undefined);
      expect(new Set(attemptIds).size).toBe(2);
      expect(body).toContain('name="audio"');
      expect(body).toContain('name="durationMs"');
      expect(body).toContain('name="timeZone"');
    } finally {
      await context.close();
    }
  });

  test("said right stops counting, and sends that same recording to the API with the learner's token", async ({
    browser,
    noProgressUser,
  }) => {
    const [{ lesson }, context] = await Promise.all([
      playableLessonFixture({ steps: ["spokenAnswer", "summary"] }),
      browser.newContext({
        permissions: ["microphone"],
        storageState: noProgressUser.storageState,
      }),
    ]);

    const page = await context.newPage();
    const takeId = crypto.randomUUID();
    const takes: Request[] = [];
    const sent: Request[] = [];

    await page.route(SPOKEN_ANSWERS_URL, async (route) => {
      takes.push(route.request());

      await route.fulfill({
        json: { ...GRADE, attemptId: takeId, disputeId: takeId },
        status: 200,
      });
    });

    await page.route(`**/v1/spoken-takes/${takeId}/dispute`, async (route) => {
      sent.push(route.request());
      await route.fulfill({ json: { recording: "wanted", status: "disputed" }, status: 200 });
    });

    await page.route(`**/v1/spoken-takes/${takeId}/recording`, async (route) => {
      sent.push(route.request());
      await route.fulfill({ json: { status: "stored" }, status: 200 });
    });

    try {
      await page.goto(`/learn/${lesson.id}`);
      await sayIt(page);

      const saidRight = page.getByRole("button", { name: "I said it right" });

      // The bar grows for 200ms as the verdict opens, and a press sent then can miss the button.
      await saidRight.evaluate(async (button) => {
        const band = button.closest("[data-slot=bottom-bar-band]");
        await Promise.all(band?.getAnimations().map((rise) => rise.finished) ?? []);
      });

      await saidRight.click();

      await expect(page.getByText("Not counted", { exact: true })).toBeVisible();
      await expect(page.getByText("What we heard")).toBeHidden();

      await page.getByRole("button", { name: "Send recording" }).click();

      await expect(page.getByText("Recording sent")).toBeVisible();

      const [dispute, recording] = sent;
      const graded = takes[0]?.postDataBuffer();
      const shared = recording?.postDataBuffer();

      expect(sent).toHaveLength(2);
      expect(dispute?.method()).toBe("POST");
      expect(dispute?.headers().authorization).toMatch(/^Bearer /u);
      expect(recording?.headers().authorization).toMatch(/^Bearer /u);
      expect(recording?.postData()).toContain('name="audio"');
      expect(graded && shared && audioPart(shared).equals(audioPart(graded))).toBe(true);
    } finally {
      await context.close();
    }
  });
});

/** A multipart body's `audio` file, byte for byte. */
function audioPart(body: Buffer): Buffer {
  const start = body.indexOf('name="audio"');
  const contentStart = body.indexOf("\r\n\r\n", start) + 4;
  const boundary = body.subarray(0, body.indexOf("\r\n"));
  return body.subarray(contentStart, body.indexOf(boundary, contentStart) - 2);
}
