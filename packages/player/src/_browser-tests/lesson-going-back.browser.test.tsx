import { type LessonMap } from "@zoonk/core/library/lessons/lesson-map";
import {
  activityContentFixtures,
  engineModeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import {
  checkActivity,
  expectCount,
  expectSideBySide,
  expectVerdict,
  pressOnSlider,
  sortCard,
  valueInput,
} from "../_test-utils/activity-player";
import { atViewport } from "../_test-utils/browser-viewport";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import {
  type ActivityContent,
  activityStep,
  explanationStep,
  languageStep,
} from "../preview/preview-steps";
import type * as ActivityAudio from "../activities/_utils/activity-audio";

const piano = vi.hoisted(() => {
  const silenced = vi.fn();
  const start = vi.fn(() => silenced);
  return { silenced, start, voice: () => ({ ready: Promise.resolve(), start, stop: vi.fn() }) };
});

vi.mock("smplr", () => ({ Soundfont: piano.voice, SplendidGrandPiano: piano.voice }));

const audioStart = vi.hoisted((): { hold: Promise<unknown>; started: number } => ({
  hold: Promise.resolve(),
  started: 0,
}));

// A device can take a while to start its sound, and the learner can leave meanwhile.
vi.mock("../activities/_utils/activity-audio", async (importOriginal) => {
  const audio = await importOriginal<typeof ActivityAudio>();

  return {
    ...audio,
    startActivityAudio: async () => {
      await audioStart.hold;
      const context = await audio.startActivityAudio();
      audioStart.started += 1;
      return context;
    },
  };
});

const DEVICE_DELAY_KEY = "zoonk:rhythm-device-delay";
const LETTER_SOUND = "https://audio.zoonk.test/ja-a.mp3";

function immediateStops(stop: { mock: { calls: unknown[][] } }): number {
  return stop.mock.calls.filter((args) => args.length === 0).length;
}

const reading = explanationStep({
  text: "A chemical change makes a new substance.",
  title: "Two kinds of change",
});

function letter({ audioUrl, symbol }: { audioUrl: string | null; symbol: string }) {
  return languageStep("alphabet", {
    audioText: symbol,
    audioUrl,
    forms: [],
    pronunciation: `Say ${symbol} as it's written.`,
    readingAid: symbol,
    symbol,
  });
}

const SINE_MAP: LessonMap = {
  ideas: [{ label: "Sine", text: "Sine is the height." }],
  shape: "nested",
};

const DOUBLED_LINE = "const doubled = numbers.map((n) => n + n);";

const javascriptRunner = {
  ...activityContentFixtures.codeRunner,
  fields: {
    editableLines: [2],
    expectedOutput: "[ 2, 4, 6 ]",
    language: "javascript",
    mistakes: [],
    solution:
      "const numbers = [1, 2, 3];\nconst doubled = numbers.map((n) => n * 2);\nconsole.log(doubled);",
    starterCode:
      "const numbers = [1, 2, 3];\nconst doubled = numbers.map((n) => n);\nconsole.log(doubled);",
  },
  prompt: "Double every number.",
};

function playLesson(steps: Parameters<typeof buildLesson>[0]) {
  renderLessonPlayer({ lesson: buildLesson(steps) });
}

function activity(content: ActivityContent = activityContentFixtures.categorize) {
  return activityStep({ content });
}

function unitCircle() {
  return activity(activityContentFixtures.unitCircle);
}

async function turnToThirtyDegrees() {
  await pressOnSlider("Point on the circle", "ArrowRight", 6);
  await expect.element(valueInput()).toHaveValue("0.5");
}

async function goBackAndReturn() {
  await page.getByRole("button", { name: "Previous screen" }).click();
  await expect.element(page.getByRole("heading", { name: "Two kinds of change" })).toBeVisible();
  await page.getByRole("button", { name: /^Continue/u }).click();
}

describe("going back to reread", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    piano.start.mockClear();
    piano.silenced.mockClear();
    audioStart.hold = Promise.resolve();
    audioStart.started = 0;
    localStorage.removeItem(DEVICE_DELAY_KEY);
  });

  it("keeps an activity as the learner left it until they come back and check it", async () => {
    playLesson([reading, activity()]);
    await page.getByRole("button", { name: /^Continue/u }).click();
    await sortCard({ group: "Same substance", item: "Melting ice" });

    await goBackAndReturn();

    await expect.element(page.getByText("1 of 3 sorted", { exact: true })).toBeVisible();
    await sortCard({ group: "New substance", item: "Rusting iron" });
    await sortCard({ group: "New substance", item: "Burning wood" });
    await checkActivity();
    await expectVerdict("Correct!");
  });

  it("brings a chart back where the learner moved it, never at the check's answer", async () => {
    const { calculator } = engineModeFixtures.formulaModel;
    playLesson([reading, activity({ ...calculator, template: "formulaModel" })]);
    await page.getByRole("button", { name: /^Continue/u }).click();
    await pressOnSlider("Extra per month", "ArrowRight", 2);
    await expect.element(valueInput()).not.toHaveValue("");
    const field = valueInput().element();
    const typed = field instanceof HTMLInputElement ? field.value : "";

    await goBackAndReturn();

    await expect
      .element(page.getByRole("slider", { name: "Extra per month" }))
      .toHaveAttribute("aria-valuenow", "100");

    await expect.element(valueInput()).toHaveValue(typed);
    await checkActivity();
    await expectVerdict("Not quite");
  });

  it("brings a checked code runner back with the code that printed its output", async () => {
    playLesson([activity(javascriptRunner), reading]);
    const line = page.getByRole("textbox", { name: "Line 2, yours to edit" });
    await line.fill(DOUBLED_LINE);
    await page.getByRole("button", { name: "Run" }).click();
    await expectCount(page.getByText("[ 2, 4, 6 ]", { exact: true }), 2);
    await checkActivity();
    await expectVerdict("Correct!");
    await page.getByRole("button", { name: /^Continue/u }).click();
    await expect.element(page.getByRole("heading", { name: "Two kinds of change" })).toBeVisible();

    await page.getByRole("button", { name: "Previous screen" }).click();

    await expectVerdict("Correct!");

    await expect
      .element(page.getByRole("group", { name: "Code" }).getByText(DOUBLED_LINE, { exact: true }))
      .toBeVisible();
  });

  it("shows a missed activity's first attempt where the learner left it, after its retry starts over", async () => {
    const { calculator } = engineModeFixtures.formulaModel;
    playLesson([reading, activity({ ...calculator, template: "formulaModel" })]);
    await page.getByRole("button", { name: /^Continue/u }).click();
    await pressOnSlider("Extra per month", "ArrowRight", 2);
    await checkActivity();
    await expectVerdict("Not quite");
    await page.getByRole("button", { name: /^Continue/u }).click();

    const slider = page.getByRole("slider", { name: "Extra per month" });
    await expect.element(slider).not.toHaveAttribute("aria-valuenow", "100");

    await page.getByRole("button", { name: "Previous screen" }).click();

    await expectVerdict("Not quite");
    await expect.element(slider).toHaveAttribute("aria-valuenow", "100");
  });

  it("brings a checked canvas back as the learner left it from the lesson map", async () => {
    renderLessonPlayer({ lesson: buildLesson([unitCircle()], { summary: SINE_MAP }) });
    await turnToThirtyDegrees();
    await checkActivity();
    await expectVerdict("Correct!");
    await page.getByRole("button", { name: /^Continue/u }).click();
    await expect.element(page.getByRole("heading", { name: "Lesson map" })).toBeVisible();

    await page.getByRole("button", { name: "Previous screen" }).click();

    await expect
      .element(page.getByRole("slider", { name: "Point on the circle" }))
      .toHaveAttribute("aria-valuenow", "30");
  });

  it("scrolls to each verdict while earlier checked screens stay kept", async () => {
    await atViewport({ height: 700, width: 1368 }, async () => {
      playLesson([unitCircle(), unitCircle()]);
      await turnToThirtyDegrees();
      await checkActivity();
      await expectVerdict("Correct!");
      await page.getByRole("button", { name: /^Continue/u }).click();
      await turnToThirtyDegrees();
      await checkActivity();

      await expect
        .element(page.getByRole("region", { name: "Answer feedback" }))
        .toBeInViewport({ ratio: 1 });
    });
  });

  it("shows a finished match board with each word beside its match", async () => {
    const pairs = [
      { left: "Electron", right: "Negative charge" },
      { left: "Proton", right: "Positive charge" },
    ];

    playLesson([languageStep("matchColumns", { pairs }), reading]);

    for (const { left, right } of pairs) {
      // oxlint-disable-next-line no-await-in-loop -- A pair is matched by tapping its sides in turn.
      await page.getByRole("button", { exact: true, name: left }).click();
      // oxlint-disable-next-line no-await-in-loop -- A pair is matched by tapping its sides in turn.
      await page.getByRole("button", { exact: true, name: right }).click();
    }

    await page.getByRole("button", { name: /^Continue/u }).click();
    await expect.element(page.getByRole("heading", { name: "Two kinds of change" })).toBeVisible();
    await page.getByRole("button", { name: "Previous screen" }).click();

    for (const { left, right } of pairs) {
      const leftCard = page.getByRole("button", {
        exact: true,
        name: `${left}, matched with ${right}`,
      });

      const rightCard = page.getByRole("button", {
        exact: true,
        name: `${right}, matched with ${left}`,
      });

      // oxlint-disable-next-line no-await-in-loop -- Each pair is checked in turn.
      await expectSideBySide(leftCard, rightCard);
      // oxlint-disable-next-line no-await-in-loop -- Each pair is checked in turn.
      await expect.element(leftCard).toBeDisabled();
      // oxlint-disable-next-line no-await-in-loop -- Each pair is checked in turn.
      await expect.element(rightCard).toBeDisabled();
    }
  });

  it("starts a missed activity over when it comes back, its first attempt a screen back", async () => {
    playLesson([reading, activity()]);
    await page.getByRole("button", { name: /^Continue/u }).click();
    await sortCard({ group: "Same substance", item: "Melting ice" });
    await sortCard({ group: "New substance", item: "Rusting iron" });
    await sortCard({ group: "Same substance", item: "Burning wood" });
    await checkActivity();
    await expectVerdict("Not quite");

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByText("0 of 3 sorted", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Previous screen" }).click();
    await expectVerdict("Not quite");
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByText("0 of 3 sorted", { exact: true })).toBeVisible();
  });

  it("keeps a retry's work while the learner looks back at its first attempt", async () => {
    const { calculator } = engineModeFixtures.formulaModel;
    playLesson([reading, activity({ ...calculator, template: "formulaModel" })]);
    await page.getByRole("button", { name: /^Continue/u }).click();
    await pressOnSlider("Extra per month", "ArrowRight", 2);
    await checkActivity();
    await expectVerdict("Not quite");
    await page.getByRole("button", { name: /^Continue/u }).click();

    const slider = page.getByRole("slider", { name: "Extra per month" });
    await expect.element(slider).not.toHaveAttribute("aria-valuenow", "100");
    await pressOnSlider("Extra per month", "ArrowRight", 2);
    await expect.element(slider).toHaveAttribute("aria-valuenow", "100");

    await page.getByRole("button", { name: "Previous screen" }).click();
    await expectVerdict("Not quite");
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(slider).toHaveAttribute("aria-valuenow", "100");
    await expect.element(page.getByRole("button", { name: /^Check/u })).toBeVisible();
  });

  it("starts a rhythm run or a sound check over when the learner leaves it halfway", async () => {
    localStorage.removeItem(DEVICE_DELAY_KEY);
    const stop = vi.spyOn(AudioScheduledSourceNode.prototype, "stop");
    playLesson([reading, activity(activityContentFixtures.rhythmTapper)]);
    await page.getByRole("button", { name: /^Continue/u }).click();
    await page.getByRole("button", { exact: true, name: "Start the beat" }).click();

    await expect
      .element(page.getByRole("button", { name: "Skip for now" }))
      .not.toBeInTheDocument();

    await goBackAndReturn();

    const soundCheckStops = immediateStops(stop);
    expect(soundCheckStops).toBeGreaterThan(0);

    await expect.element(page.getByRole("button", { name: "Skip for now" })).toBeVisible();
    await page.getByRole("button", { name: "Skip for now" }).click();
    await page.getByRole("button", { name: "Start tapping" }).click();
    await expect.element(page.getByRole("button", { name: "Start tapping" })).toBeDisabled();

    await goBackAndReturn();

    expect(immediateStops(stop)).toBeGreaterThan(soundCheckStops);
    await expect.element(page.getByRole("button", { name: "Start tapping" })).toBeEnabled();
  });

  it("plays a screen's sound again when the learner comes back to it", async () => {
    const played: string[] = [];

    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function play(
      this: HTMLMediaElement,
    ) {
      played.push(this.src);
      return Promise.resolve();
    });

    renderLessonPlayer({
      lesson: buildLesson(
        [
          reading,
          letter({ audioUrl: LETTER_SOUND, symbol: "あ" }),
          letter({ audioUrl: null, symbol: "か" }),
        ],
        { language: "pt", targetLanguage: "ja" },
      ),
    });

    await page.getByRole("button", { name: /^Continue/u }).click();
    await expect.poll(() => played).toContain(LETTER_SOUND);
    const playedBefore = played.length;

    await goBackAndReturn();

    await expect.poll(() => played.length).toBeGreaterThan(playedBefore);
    expect(new Set(played)).toStrictEqual(new Set([LETTER_SOUND]));
  });

  it("never starts a sound check its screen was left before its sound came on", async () => {
    localStorage.removeItem(DEVICE_DELAY_KEY);
    const sound = Promise.withResolvers<null>();
    audioStart.hold = sound.promise;
    playLesson([reading, activity(activityContentFixtures.rhythmTapper)]);
    await page.getByRole("button", { name: /^Continue/u }).click();
    await page.getByRole("button", { exact: true, name: "Start the beat" }).click();
    await page.getByRole("button", { name: "Previous screen" }).click();
    await expect.element(page.getByRole("heading", { name: "Two kinds of change" })).toBeVisible();
    const createOscillator = vi.spyOn(AudioContext.prototype, "createOscillator");
    sound.resolve(null);
    await expect.poll(() => audioStart.started).toBe(1);
    expect(createOscillator).not.toHaveBeenCalled();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect
      .element(page.getByRole("button", { exact: true, name: "Start the beat" }))
      .toBeVisible();

    await expect.element(page.getByRole("button", { name: "Skip for now" })).toBeVisible();
  });

  it("stops every note of a melody when the learner leaves it", async () => {
    playLesson([reading, activity(activityContentFixtures.notationPlayer)]);
    await page.getByRole("button", { name: /^Continue/u }).click();
    await page.getByRole("button", { name: "Play the melody" }).click();
    await expect.element(page.getByText(/^Bar \d of 4$/u)).toBeVisible();
    expect(piano.silenced).not.toHaveBeenCalled();

    await goBackAndReturn();

    expect(piano.silenced).toHaveBeenCalledTimes(piano.start.mock.calls.length);
    await expect.element(page.getByRole("button", { name: "Play the melody" })).toBeVisible();
  });

  it("never plays a melody its screen was left before its sound came on", async () => {
    const sound = Promise.withResolvers<null>();
    audioStart.hold = sound.promise;

    playLesson([reading, activity(activityContentFixtures.notationPlayer)]);
    await page.getByRole("button", { name: /^Continue/u }).click();
    await page.getByRole("button", { name: "Play the melody" }).click();
    await page.getByRole("button", { name: "Previous screen" }).click();
    await expect.element(page.getByRole("heading", { name: "Two kinds of change" })).toBeVisible();
    sound.resolve(null);
    await expect.poll(() => audioStart.started).toBe(1);

    expect(piano.start).not.toHaveBeenCalled();
  });
});
