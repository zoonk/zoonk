import { rhythmTapTimes } from "@zoonk/core/library/activities/templates/_utils/music";
import {
  activityContentFixtures,
  engineModeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { useState } from "react";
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
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { chooseScreenOption } from "../_test-utils/screen-options";
import { startTodayAtNoon } from "../_test-utils/today-at-noon";
import { useLessonPlayer } from "../lesson/lesson-player-context";
import { LessonPlayerShell } from "../lesson/lesson-player-shell";
import { CANT_LISTEN_TODAY } from "../lesson/use-today-choice";
import { buildLesson } from "../preview/preview-lesson";
import { activityStep } from "../preview/preview-steps";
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

const DEVICE_DELAY_KEY = "zoonk:rhythm-device-delay";

const QUICK_RHYTHM = {
  ...activityContentFixtures.rhythmTapper,
  fields: { ...activityContentFixtures.rhythmTapper.fields, pattern: "x...x...", rounds: 1 },
};

const RHYTHM_TAPS_MS = rhythmTapTimes(QUICK_RHYTHM.fields);
const SAVED_DELAY_MS = 400;

const REAL_TIME_TEST_TIMEOUT_MS = 30_000;

const { byEar, byEarChoice, guitar: guitarChord } = engineModeFixtures.keyboardFretboard;

function OpenSavedRhythm({ stepId }: { stepId: string }) {
  const { actions } = useLessonPlayer();
  const [opened, setOpened] = useState(false);

  if (opened) {
    return <LessonPlayerShell />;
  }

  return (
    <button
      onClick={() => {
        actions.selectAnswer(stepId, {
          answer: {
            deviceDelayMs: SAVED_DELAY_MS,
            kind: "rhythm",
            tapTimesMs: RHYTHM_TAPS_MS.map((tap) => tap + SAVED_DELAY_MS),
          },
          kind: "activity",
        });

        setOpened(true);
      }}
      type="button"
    >
      Open saved rhythm
    </button>
  );
}

function pianoKey(name: string) {
  return page.getByRole("group", { name: "Piano keys" }).getByRole("button", { exact: true, name });
}

async function pickFret({ position, string }: { position: string; string: string }) {
  await page
    .getByRole("radiogroup", { name: string })
    .getByRole("radio", { name: position })
    .click();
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
    localStorage.removeItem(DEVICE_DELAY_KEY);
    localStorage.removeItem(CANT_LISTEN_TODAY);
  });

  it("notation: the melody plays bar by bar in staff or tab", async () => {
    openActivity({ template: "notationPlayer" });

    await expect.element(page.getByText("Ode to Joy")).toBeVisible();
    await expect.element(page.getByText("Beethoven, 1824")).toBeVisible();
    await expect.element(page.getByText(/Bar 1: E, E, F, G\./u)).toBeInTheDocument();

    await page.getByRole("radio", { name: "Guitar frets" }).click();

    await expect.element(page.getByRole("img", { name: "Ode to Joy" })).toBeVisible();

    await expect
      .poll(() => document.querySelectorAll(".abcjs-tab-number").length)
      .toBeGreaterThan(0);

    // This four-bar melody fits on one line at desktop width.
    expect(document.querySelectorAll(".abcjs-clef")).toHaveLength(1);

    await page.getByRole("button", { name: "Play the melody" }).click();

    await expect.element(page.getByText(/^Bar \d of 4$/u)).toBeVisible();

    await page.getByRole("button", { name: "Stop" }).click();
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

  it("plays and checks a melody in order, including a repeated key after undo", async () => {
    const notes = ["C4", "D4", "E4", "D4", "C4"];

    const { reopenSaved } = openActivityToResume({
      ...activityContentFixtures.keyboardFretboard,
      fields: { instruments: ["piano"], target: { kind: "notes", notes } },
      prompt: "Play C, D, E, D, C.",
    });

    await pianoKey("C").click();
    await pianoKey("D").click();
    await pianoKey("E").click();
    await pianoKey("D").click();
    await pianoKey("C").click();

    await expect.element(page.getByText("C, D, E, D, C", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Undo" }).click();
    await pianoKey("C").click();
    start.mockClear();
    await page.getByRole("button", { name: "Play the sound" }).click();

    await expect
      .poll(() => start.mock.calls.map(([event]) => event.note))
      .toStrictEqual([60, 62, 64, 62, 60]);

    const times = start.mock.calls.map(([event]) => event.time);

    expect((times.at(-1) ?? 0) - (times[0] ?? 0)).toBeCloseTo(2.8);

    await checkActivity();
    await expectVerdict("Correct!");
    await reopenSaved();

    await expect.element(page.getByText("C, D, E, D, C", { exact: true })).toBeVisible();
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

    const low = page.getByRole("group", { name: "Low E string" });

    await expect.element(low.getByText("F", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Play the sound" }).click();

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

    const low = page.getByRole("radiogroup", { name: "Low E string" });

    await expect.element(low.getByRole("radio", { name: "Open, E" })).toBeChecked();

    await pickFret({ position: "Fret 1, F", string: "Low E string" });
    await checkActivity();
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
    const mark = low.getByText("G", { exact: true });

    await expect.element(mark).not.toBeInTheDocument();

    await low.getByRole("button", { name: "Fret 3, G" }).click();
    await low.getByRole("button", { name: "Fret 1, F" }).click();
    await page.getByRole("button", { name: "Undo" }).click();

    await expect.element(mark).toBeVisible();

    await low.getByRole("button", { name: "Fret 1, F" }).click();
    await low.getByRole("button", { name: "Fret 1, F" }).click();
    await low.getByRole("button", { name: "Open, E" }).click();
    await checkActivity();
    await expectVerdict("Correct!");
  });

  it("keyboard by ear: the sound isn't named until the notes heard are found", async () => {
    openActivity({ content: byEar, template: "keyboardFretboard" });

    await expect.element(page.getByText("Your notes", { exact: true })).toBeVisible();
    await expect.element(page.getByText("2 notes", { exact: true })).not.toBeInTheDocument();
    await expect.element(pianoKey("C")).not.toHaveAttribute("aria-pressed");

    await chooseScreenOption("I can’t listen now");

    await expect.element(page.getByText("The sound plays: C, G").first()).toBeVisible();

    await chooseScreenOption("I can listen now");
    await page.getByRole("button", { name: "Play the sound" }).click();
    await pianoKey("C").click();
    await pianoKey("G").click();
    await checkActivity();
    await expectVerdict("Correct!");

    await expect.element(page.getByText("Your notes", { exact: true })).toBeVisible();
  });

  it("keeps the attempt playable beside the correction after a melody miss", async () => {
    openActivity({ content: byEar, template: "keyboardFretboard" });
    await pianoKey("G").click();
    await pianoKey("C").click();
    await checkActivity();
    await expectVerdict("Not quite");

    await expect.element(page.getByText("On the keys: G, C")).toBeInTheDocument();

    await expect
      .element(page.getByRole("region", { name: "Answer feedback" }).getByText("C, G"))
      .toBeVisible();

    start.mockClear();
    await page.getByRole("button", { name: "Hear your notes" }).click();

    await expect.poll(() => start.mock.calls.map(([event]) => event.note)).toStrictEqual([67, 60]);

    start.mockClear();
    await page.getByRole("button", { name: "Play the sound" }).click();

    await expect.poll(() => start.mock.calls.map(([event]) => event.note)).toStrictEqual([60, 67]);
  });

  it("rhythm: the sound check is asked once per device and can be taken again", async () => {
    const lesson = buildLesson([activityStep({ content: activityContentFixtures.rhythmTapper })]);

    const firstVisit = renderLessonPlayer({ lesson });

    await expect.element(page.getByRole("heading", { name: "Set up your sound" })).toBeVisible();

    await page.getByRole("button", { name: "Skip for now" }).click();

    await expect.element(page.getByRole("button", { name: "Start tapping" })).toBeVisible();

    firstVisit.unmount();
    localStorage.setItem(DEVICE_DELAY_KEY, "180");
    renderLessonPlayer({ lesson });

    await expect.element(page.getByRole("button", { name: "Start tapping" })).toBeVisible();

    await expectCount(page.getByRole("heading", { name: "Set up your sound" }), 0);

    await page.getByRole("button", { name: "Check the sound delay again" }).click();

    await expect.element(page.getByRole("heading", { name: "Set up your sound" })).toBeVisible();

    await expect
      .element(page.getByRole("button", { exact: true, name: "Start the beat" }))
      .toBeVisible();
  });

  it("rhythm: tapping on the beats is right", { timeout: REAL_TIME_TEST_TIMEOUT_MS }, async () => {
    openActivities({ contents: [QUICK_RHYTHM] });
    await page.getByRole("button", { name: "Skip for now" }).click();
    await page.getByRole("button", { name: "Start tapping" }).click();

    await expect
      .element(page.getByRole("button", { name: /Get ready…|Tap here/u }))
      .toHaveAttribute("aria-disabled", "false");

    tapRhythm();

    await expect.element(page.getByText("2 of 2 taps on time."), { timeout: 15_000 }).toBeVisible();

    await expect.element(page.getByRole("button", { name: "Try again" })).toBeVisible();

    await checkActivity();
    await expectVerdict("Correct!");
  });

  it("rhythm: a saved answer can be checked before this device's sound has been set up", async () => {
    const step = activityStep({ content: QUICK_RHYTHM });

    renderLessonPlayer({
      children: <OpenSavedRhythm stepId={step.id} />,
      lesson: buildLesson([step]),
    });

    await page.getByRole("button", { name: "Open saved rhythm" }).click();

    await expect.element(page.getByText("2 of 2 taps on time.")).toBeVisible();

    await expect
      .element(page.getByRole("button", { name: "Start the beat" }))
      .not.toBeInTheDocument();

    await checkActivity();
    await expectVerdict("Correct!");
  });

  it("musicianship lesson: hear a chord, name it, then play one on guitar", async () => {
    openActivities({ contents: [byEarChoice, guitarChord] });
    await page.getByRole("button", { name: "Play the sound" }).click();
    await page.getByRole("radio", { name: /A minor chord/u }).click();
    await checkActivity();
    await expectVerdict("Correct!");
    await page.getByRole("button", { name: /^Continue/u }).click();

    await pickFret({ position: "Fret 3, G", string: "Low E string" });
    await pickFret({ position: "Fret 2, B", string: "A string" });
    await pickFret({ position: "Open, D", string: "D string" });
    await pickFret({ position: "Open, G", string: "G string" });
    await pickFret({ position: "Open, B", string: "B string" });
    await pickFret({ position: "Fret 3, G", string: "High E string" });
    await checkActivity();
    await expectVerdict("Correct!");
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
  });
});

describe("music activities with a keyboard only", () => {
  it("keyboard: changing one note turns C major into C minor", async () => {
    openActivity({ template: "keyboardFretboard" });

    await expect.element(page.getByText("C major", { exact: true })).toBeVisible();
    await expect.element(pianoKey("E")).toHaveAttribute("aria-pressed", "true");
    await expect.element(page.getByText("Same chord on guitar")).toBeVisible();

    await focusOn(pianoKey("C"));
    await press("ArrowRight", 4);

    await expect.element(pianoKey("E")).toHaveFocus();

    await press("Enter");
    await press("ArrowLeft");
    await press("Enter");
    await focusOn(page.getByRole("button", { name: "Check" }));
    await press("Enter");

    await expectVerdict("Correct!");

    await expect.element(page.getByText("C, E♭, G")).toBeVisible();
  });
});
