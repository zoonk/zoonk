import { rhythmTapTimes } from "@zoonk/core/library/activities/templates/_utils/music";
import {
  activityContentFixtures,
  engineModeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { samplePractice } from "@zoonk/testing/fixtures/activity-contents/activity-checks";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import {
  checkActivity,
  expectCount,
  expectVerdict,
  focusOn,
  openActivities,
  openActivity,
  openActivityToResume,
  press,
} from "../_test-utils/activity-player";
import { chooseScreenOption } from "../_test-utils/screen-options";
import { startTodayAtNoon } from "../_test-utils/today-at-noon";
import { CANT_LISTEN_TODAY } from "../lesson/use-today-choice";
import type * as RhythmClock from "../activities/rhythm-tapper/rhythm-clock";

const start = vi.hoisted(() => vi.fn((_event: { note: number; time: number }) => vi.fn()));
const instrument = vi.hoisted(() => () => ({ ready: Promise.resolve(), start, stop: vi.fn() }));

vi.mock("smplr", () => ({ Soundfont: instrument, SplendidGrandPiano: instrument }));

const heard = vi.hoisted(() => ({ lastMs: Number.NaN }));

// A busy machine delivers a real key press late, so the rhythm's taps are stamped on the activity's own clock instead.
vi.mock("../activities/rhythm-tapper/rhythm-clock", async (importOriginal) => {
  const clock = await importOriginal<typeof RhythmClock>();

  return {
    heardAtMs: (context: AudioContext, audioTime: number) => {
      heard.lastMs = clock.heardAtMs(context, audioTime);
      return heard.lastMs;
    },
  };
});

const QUICK_RHYTHM = {
  ...activityContentFixtures.rhythmTapper,
  fields: { ...activityContentFixtures.rhythmTapper.fields, pattern: "x...x...", rounds: 1 },
};

const RHYTHM_TAPS_MS = rhythmTapTimes(QUICK_RHYTHM.fields);

const REAL_TIME_TEST_TIMEOUT_MS = 30_000;

const { byEar, byEarChoice, guitar: guitarChord } = engineModeFixtures.keyboardFretboard;

function pianoKey(name: string) {
  return page.getByRole("group", { name: "Piano keys" }).getByRole("button", { exact: true, name });
}

const playIt = () => page.getByRole("button", { name: "Play it" });
const yourNotes = () => page.getByRole("list", { name: "Your notes" });

async function pickFret({ position, string }: { position: string; string: string }) {
  await page.getByRole("group", { name: string }).getByRole("button", { name: position }).click();
}

function tapRhythm() {
  for (const tapMs of RHYTHM_TAPS_MS) {
    const tap = new KeyboardEvent("keydown", { bubbles: true, key: " " });
    Object.defineProperty(tap, "timeStamp", { value: heard.lastMs + tapMs });
    (document.activeElement ?? document.body).dispatchEvent(tap);
  }
}

describe("music activities", () => {
  beforeEach(() => {
    startTodayAtNoon();
    localStorage.removeItem(CANT_LISTEN_TODAY);
  });

  it("notation: the melody can be heard again while its question is open", async () => {
    openActivity({ template: "notationPlayer" });

    await expect.element(page.getByText("Ode to Joy · Beethoven, 1824")).toBeVisible();
    await expect.element(page.getByText(/Bar 1: E, E, F, G\./u)).toBeInTheDocument();
    await expect.element(page.getByRole("img", { name: "Ode to Joy" })).toBeVisible();

    // This four-bar melody fits on one line at desktop width.
    await expect.poll(() => document.querySelectorAll(".abcjs-clef")).toHaveLength(1);

    await page.getByRole("button", { exact: true, name: "Listen" }).click();

    await expect.poll(() => document.querySelector(".notation-playing")).not.toBeNull();

    await page.getByRole("radio", { name: "By steps" }).click();
    await checkActivity();
    await expectVerdict("Correct!");
  });

  it("notation: a screen reader hears each note as the staff writes it", async () => {
    const fixture = activityContentFixtures.notationPlayer;

    openActivity({
      content: {
        ...fixture,
        fields: { ...fixture.fields, notation: "X:1\nM:4/4\nL:1/4\nK:Eb\nE ^C _G [B,C]|]" },
      },
      template: "notationPlayer",
    });

    await expect
      .element(page.getByText("Bar 1: E flat, C sharp, G flat, B flat, C sharp."))
      .toBeInTheDocument();
  });

  it("notation: a repeated bar is read once, and a second ending as its own bar", async () => {
    const fixture = activityContentFixtures.notationPlayer;

    openActivity({
      content: {
        ...fixture,
        fields: {
          ...fixture.fields,
          notation: "X:1\nM:4/4\nL:1/4\nK:C\n|:C D E F|1 G A B c:|2 c B A G|]",
        },
      },
      template: "notationPlayer",
    });

    await expect
      .element(page.getByText("Bar 1: C, D, E, F. Bar 2: G, A, B, C. Bar 3: C, B, A, G."))
      .toBeInTheDocument();
  });

  it("plays a melody in order, with a note taken out and put back", async () => {
    const notes = ["C4", "D4", "E4", "D4", "C4"];

    const { reopenSaved } = openActivityToResume({
      ...activityContentFixtures.keyboardFretboard,
      fields: { instruments: ["piano"], target: { kind: "notes", notes } },
      prompt: "Play C, D, E, D, C.",
    });

    await pianoKey("C").click();
    await pianoKey("D").click();
    await pianoKey("E").click();
    await pianoKey("E").click();

    await expect.element(playIt()).toBeDisabled();

    await pianoKey("C").click();
    await yourNotes().getByRole("button", { name: "Take out E" }).nth(1).click();
    await pianoKey("D").click();
    start.mockClear();
    await playIt().click();

    await expect
      .poll(() => start.mock.calls.map(([event]) => event.note))
      .toStrictEqual([60, 62, 64, 62, 60]);

    const times = start.mock.calls.map(([event]) => event.time);

    expect((times.at(-1) ?? 0) - (times[0] ?? 0)).toBeCloseTo(2.8);

    await expectVerdict("Correct!");
    await reopenSaved();

    await expect.element(yourNotes()).toHaveTextContent("CDEDC");
  });

  it("shows and plays the marked low F in a guitar question before any fret is pressed", async () => {
    openActivity({
      content: {
        check: {
          kind: "choice",
          options: [
            {
              id: "first",
              isCorrect: true,
              reason: "F is a half step above open E.",
              text: "First",
            },
            { id: "third", isCorrect: false, reason: "The third fret gives G.", text: "Third" },
          ],
          question: "Which fret is marked?",
        },
        fields: { instruments: ["guitar"], target: { kind: "notes", notes: ["F2"] } },
        prompt: "Look at the low E string.",
        template: "keyboardFretboard",
      },
      template: "keyboardFretboard",
    });

    await expect
      .element(page.getByRole("img", { name: /^Low E string, Fret 1, F;/u }).getByText("F"))
      .toBeVisible();

    await page.getByRole("button", { exact: true, name: "Listen" }).click();

    await expect.poll(() => start.mock.calls.map(([event]) => event.note)).toStrictEqual([41]);
  });

  it("moves the open low E to F at the first fret without leaving E behind", async () => {
    openActivity({
      content: {
        ...guitarChord,
        fields: {
          instruments: ["guitar"],
          start: { kind: "notes", notes: ["E2"] },
          target: { kind: "notes", notes: ["F2"] },
        },
        prompt: "Move the low E string to the first fret.",
      },
      template: "keyboardFretboard",
    });

    const low = page.getByRole("group", { name: "Low E string" });

    await expect
      .element(low.getByRole("button", { name: "Open, E" }))
      .toHaveAttribute("aria-pressed", "true");

    await pickFret({ position: "Fret 1, F", string: "Low E string" });
    await playIt().click();
    await expectVerdict("Correct!");
  });

  it("plays repeated frets on one guitar string in order", async () => {
    openActivity({
      content: {
        ...guitarChord,
        fields: { instruments: ["guitar"], target: { kind: "notes", notes: ["G", "F", "F", "E"] } },
        prompt: "Play G, F, F, E.",
      },
      template: "keyboardFretboard",
    });

    const low = page.getByRole("group", { name: "Low E string" });

    await low.getByRole("button", { name: "Fret 3, G" }).click();
    await low.getByRole("button", { name: "Fret 1, F" }).click();
    await low.getByRole("button", { name: "Fret 1, F" }).click();
    await low.getByRole("button", { name: "Open, E" }).click();
    await playIt().click();
    await expectVerdict("Correct!");
  });

  it("keyboard by ear: the sound comes first, and isn't named until its notes are found", async () => {
    openActivity({ content: byEar, template: "keyboardFretboard" });

    await expect.element(playIt()).not.toBeInTheDocument();

    await expectCount(yourNotes().getByRole("img", { name: "Empty" }), 2);

    await chooseScreenOption("I can’t listen now");

    await expect.element(page.getByText("The sound plays: C, G").first()).toBeVisible();

    await chooseScreenOption("I can listen now");
    await page.getByRole("button", { exact: true, name: "Listen" }).click();
    await pianoKey("C").click();
    await pianoKey("G").click();
    await playIt().click();
    await expectVerdict("Correct!");
  });

  it("goes on from a melody miss: the wrong places are marked, and the right notes finish it", async () => {
    openActivity({
      content: { ...byEar, practice: samplePractice },
      template: "keyboardFretboard",
    });

    await page.getByRole("button", { exact: true, name: "Listen" }).click();
    await pianoKey("G").click();
    await pianoKey("C").click();
    await playIt().click();

    await expect.element(page.getByRole("region", { name: "What happened" })).toBeVisible();
    await expect.element(page.getByText("Correct!")).not.toBeInTheDocument();

    start.mockClear();
    await page.getByRole("button", { exact: true, name: "Listen" }).click();

    await expect.poll(() => start.mock.calls.map(([event]) => event.note)).toStrictEqual([60, 67]);

    await yourNotes().getByRole("button", { name: "Take out G" }).click();
    await pianoKey("C").click();
    await yourNotes().getByRole("button", { name: "Take out C" }).nth(1).click();
    await pianoKey("G").click();
    await playIt().click();
    await expectVerdict("Correct!");
  });

  it("rhythm: tapping on the beats is right", { timeout: REAL_TIME_TEST_TIMEOUT_MS }, async () => {
    openActivities({ contents: [QUICK_RHYTHM] });
    await page.getByRole("button", { name: "Start tapping" }).click();

    await expect
      .element(page.getByRole("button", { name: /Get ready…|Tap here/u }))
      .toHaveAttribute("aria-disabled", "false");

    tapRhythm();

    await expect
      .element(page.getByRole("region", { name: "Answer feedback" }).getByText("Correct!"), {
        timeout: 15_000,
      })
      .toBeVisible();
  });

  it("musicianship lesson: hear a chord, name it, then play one on guitar", async () => {
    openActivities({ contents: [byEarChoice, guitarChord] });
    await page.getByRole("button", { exact: true, name: "Listen" }).click();
    await page.getByRole("radio", { name: /A minor chord/u }).click();
    await checkActivity();
    await expectVerdict("Correct!");
    await page.getByRole("button", { name: /^Continue/u }).click();

    await pickFret({ position: "Fret 3, G", string: "Low E string" });
    await pickFret({ position: "Fret 2, B", string: "A string" });
    await pickFret({ position: "Fret 3, G", string: "High E string" });
    await playIt().click();
    await expectVerdict("Correct!");
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
  });
});

describe("music activities with a keyboard only", () => {
  it("keyboard: changing one note turns C major into C minor", async () => {
    openActivity({ template: "keyboardFretboard" });

    await expect.element(pianoKey("E")).toHaveAttribute("aria-pressed", "true");

    await focusOn(pianoKey("C"));
    await press("ArrowRight", 3);
    await press("Enter");

    await expect.element(pianoKey("E flat")).toHaveAttribute("aria-pressed", "true");
    await expect.element(pianoKey("E")).toHaveAttribute("aria-pressed", "false");

    await focusOn(playIt());
    await press("Enter");

    await expectVerdict("Correct!");
  });
});
