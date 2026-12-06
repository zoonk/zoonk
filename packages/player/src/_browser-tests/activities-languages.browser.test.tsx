import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import {
  checkActivity,
  expectVerdict,
  openActivity,
  openExplain,
} from "../_test-utils/activity-player";
import { atViewport } from "../_test-utils/browser-viewport";
import { recordPlayedClips, speechClips } from "../_test-utils/speech-clips";

async function pickEnding(ending: string) {
  await page.getByRole("button", { exact: true, name: ending }).click();
}

function rowHeights() {
  return [...document.querySelectorAll("tbody tr")].map(
    (row) => row.getBoundingClientRect().height,
  );
}

describe("language activities", () => {
  it("pattern table: each blank takes its ending", async () => {
    openActivity({ template: "patternTable" });

    await expect.element(page.getByText("Which ending does vosotros take?")).toBeVisible();

    await pickEnding("-éis");

    await expect.element(page.getByText("Which ending does ellos, ustedes take?")).toBeVisible();

    await pickEnding("-en");
    await checkActivity();
    await expectVerdict("Correct!");
  });

  it("pattern table: a wrong ending shows the right one", async () => {
    openActivity({ template: "patternTable" });
    await pickEnding("-áis");
    await pickEnding("-en");
    await checkActivity();
    await expectVerdict("Not quite");

    await expect.element(page.getByText("Correct answer: coméis")).toBeVisible();
  });

  it("pattern table: on a small phone, a wrong ending and its correction move no row on Check", async () => {
    const fixture = activityContentFixtures.patternTable;

    const rows = fixture.fields.rows.map((row) =>
      row.blank ? { ...row, labelMeaning: undefined } : row,
    );

    await atViewport({ height: 640, width: 320 }, async () => {
      openActivity({
        content: { ...fixture, fields: { ...fixture.fields, rows } },
        template: "patternTable",
      });

      await pickEnding("-áis");
      await pickEnding("-ís");

      const answering = rowHeights();
      await checkActivity();
      await expectVerdict("Not quite");

      expect(rowHeights()).toStrictEqual(answering);
    });
  });

  it("dialogue: the polite reply is best and every reply says why", async () => {
    openActivity({ template: "dialogueSimulator" });

    await expect.element(page.getByText("Buenos días, dígame.")).toBeVisible();

    await page.getByRole("radio", { name: /Dame algo para la garganta/u }).click();
    await checkActivity();
    await expectVerdict("Not quite");

    const rows = page.getByRole("radio").elements();

    const shownNumbers = rows
      .flatMap((row) => [...row.querySelectorAll("kbd")])
      .filter((key) => getComputedStyle(key).visibility !== "hidden")
      .map((key) => key.textContent?.trim())
      .filter(Boolean);

    expect(shownNumbers).toStrictEqual([]);

    const explain = await openExplain();

    await expect
      .element(explain.getByText("No greeting and a bare command sound rude to a stranger."))
      .toBeVisible();

    await expect
      .element(explain.getByText("Good morning. Do you have anything for a sore throat?"))
      .toBeVisible();
  });

  it("dialogue: a line's voice shows it's loading the first time, then plays it", async () => {
    const clips = speechClips();
    const played = recordPlayedClips();
    const answer = clips.voice.getMockImplementation();
    const gate = Promise.withResolvers<null>();

    clips.voice.mockImplementationOnce(async (input) => {
      await gate.promise;
      return answer ? answer(input) : { limit: null, status: "failed" };
    });

    openActivity({ template: "dialogueSimulator", voice: clips.voice });
    await page.getByRole("button", { name: "Hear this line" }).click();

    await expect
      .element(page.getByRole("button", { name: "Getting the audio ready…" }))
      .toHaveAttribute("aria-busy", "true");

    gate.resolve(null);

    await expect
      .poll(() => played.map((clip) => clips.textOf(clip.src)))
      .toStrictEqual(["Buenos días, dígame."]);

    await expect.element(page.getByRole("button", { name: "Hear this line" })).toBeVisible();
  });

  it("dialogue: a line replayed while its clip is still being checked plays the clip it was replaced with", async () => {
    const clips = speechClips();
    const played = recordPlayedClips();
    const answer = clips.voice.getMockImplementation();

    clips.voice.mockImplementationOnce(async (input) => {
      const outcome = answer ? await answer(input) : null;

      return outcome?.status === "ready"
        ? { ...outcome, checking: true }
        : { limit: null, status: "failed" };
    });

    openActivity({ template: "dialogueSimulator", voice: clips.voice });
    const hear = page.getByRole("button", { name: "Hear this line" });

    await hear.click();

    await expect.poll(() => played.length).toBe(1);
    await expect.element(hear).toBeVisible();

    await hear.click();

    await expect.poll(() => played.length).toBe(2);
    await expect.element(hear).toBeVisible();

    await hear.click();

    await expect.poll(() => played.length).toBe(3);

    const [first, second, third] = played.map((clip) => clip.src);

    expect(clips.voice).toHaveBeenCalledTimes(2);
    expect(second).not.toBe(first);
    expect(third).toBe(second);
  });
});
