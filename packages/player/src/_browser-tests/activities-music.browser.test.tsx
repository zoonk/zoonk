import { rhythmTapTimes } from "@zoonk/core/library/activities/templates/_utils/music";
import {
  activityContentFixtures,
  engineModeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { useState } from "react";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { page } from "vitest/browser";
import {
  checkActivity,
  expectCount,
  expectVerdict,
  focusOn,
  openActivities,
  openActivity,
  openExplain,
  press,
} from "../_test-utils/activity-player";
import { atViewport } from "../_test-utils/browser-viewport";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { useLessonPlayer } from "../lesson/lesson-player-context";
import { LessonPlayerShell } from "../lesson/lesson-player-shell";
import { CANT_LISTEN_TODAY } from "../lesson/use-today-choice";
import { previewEntries } from "../preview/preview-catalog";
import { buildLesson } from "../preview/preview-lesson";
import { activityStep } from "../preview/preview-steps";
import type * as RhythmClock from "../activities/rhythm-tapper/rhythm-clock";

const instrument = vi.hoisted(() => () => ({
  ready: Promise.resolve(),
  start: vi.fn(() => vi.fn()),
  stop: vi.fn(),
}));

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

const PHONE = { height: 812, width: 375 };
const PHONE_LANDSCAPE = { height: 375, width: 812 };
const SMALL_PHONE = { height: 640, width: 320 };
// Room for the whole keyboard in large text between the lesson's top and its bottom bar.
const TALL_SMALL_PHONE = { height: 900, width: 320 };
const HALF_TAP_TARGET_PX = 21;
// Above a white key's rounded bottom corners, where its whole width takes a tap.
const KEY_CORNER_PX = 12;
const SUBPIXEL_PX = 1;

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

function keysTop() {
  const board = document.querySelector('[data-slot="piano-keyboard"]');

  if (!board) {
    throw new Error("The piano keys are missing");
  }

  return (
    board.getBoundingClientRect().top - (board.closest("figure")?.getBoundingClientRect().top ?? 0)
  );
}

function pianoKey(name: string) {
  return page.getByRole("group", { name: "Piano keys" }).getByRole("button", { exact: true, name });
}

function exploredStep(id: string) {
  const entry = previewEntries.find((item) => item.id === id);

  if (!entry) {
    throw new Error(`No preview entry ${id}`);
  }

  return entry.screen("explore");
}

function cutOffKeys(names: string[]) {
  const shown = page.getByRole("group", { name: "Piano keys" }).element().getBoundingClientRect();

  return names.filter((name) => {
    const key = pianoKey(name).element().getBoundingClientRect();
    return key.left < shown.left - SUBPIXEL_PX || key.right > shown.right + SUBPIXEL_PX;
  });
}

function tapsLandOn(key: Element) {
  key.scrollIntoView({ block: "nearest", inline: "center" });
  const { bottom, left, width } = key.getBoundingClientRect();
  const center = left + width / 2;

  return [center - HALF_TAP_TARGET_PX, center + HALF_TAP_TARGET_PX].every(
    (x) => document.elementFromPoint(x, bottom - KEY_CORNER_PX)?.closest("button") === key,
  );
}

async function pickFret({ position, string }: { position: string; string: string }) {
  await page
    .getByRole("radiogroup", { name: string })
    .getByRole("radio", { name: position })
    .click();
}

/** The middle of what a key shows at its foot: its note's mark, or its letter. */
function noteCenter(name: string) {
  const box = pianoKey(name).element().querySelector("span")?.getBoundingClientRect();

  if (!box) {
    return null;
  }

  return { x: Math.round(box.left + box.width / 2), y: Math.round(box.top + box.height / 2) };
}

function keySpans() {
  return [...document.querySelectorAll("[data-slot='piano-key']")].map((key) => {
    const { left, width } = key.getBoundingClientRect();
    return { left: Math.round(left), width: Math.round(width) };
  });
}

function marksOutsideTheirKey() {
  return [...document.querySelectorAll("[data-slot='piano-key'] [data-slot='note-mark']")].filter(
    (mark) => {
      const inner = mark.getBoundingClientRect();
      const key = mark.closest("[data-slot='piano-key']")?.getBoundingClientRect();
      return !key || inner.left < key.left || inner.right > key.right;
    },
  );
}

const SCAN_STEP_PX = 4;
const SCAN_ROWS = [0.25, 0.5, 0.75];

/** Points across all of the keyboard in view, at several heights, where a tap lands on no key. */
function pointsOffTheKeys() {
  const keys = page.getByRole("group", { name: "Piano keys" }).element();
  keys.scrollIntoView({ block: "start" });
  const shown = keys.getBoundingClientRect();

  const xs = Array.from(
    { length: Math.floor((shown.width - 2) / SCAN_STEP_PX) },
    (_, step) => shown.left + 1 + step * SCAN_STEP_PX,
  );

  return SCAN_ROWS.flatMap((share) => {
    const y = shown.top + shown.height * share;

    return xs
      .filter((x) => !document.elementFromPoint(x, y)?.closest("[data-slot='piano-key']"))
      .map((x) => `${Math.round(x)},${Math.round(y)}`);
  });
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
    localStorage.removeItem(DEVICE_DELAY_KEY);
    localStorage.removeItem(CANT_LISTEN_TODAY);
  });

  it("keyboard: changing one note turns C major into C minor", async () => {
    openActivity({ template: "keyboardFretboard" });

    await expect.element(page.getByText("C major", { exact: true })).toBeVisible();
    await expect.element(pianoKey("E")).toHaveAttribute("aria-pressed", "true");
    await expect.element(page.getByText("Same chord on guitar")).toBeVisible();

    await pianoKey("E").click();
    await pianoKey("E flat").click();

    await expect.element(page.getByText("Your notes", { exact: true })).toBeVisible();

    await expectCount(page.getByText("C minor", { exact: true }), 0);
    await checkActivity();
    await expectVerdict("Correct!");

    await expect.element(page.getByText("C minor", { exact: true })).toBeVisible();
    await expect.element(page.getByText("C, E♭, G")).toBeVisible();
  });

  it("keyboard: pressing C puts its mark where its letter was, so nothing moves", async () => {
    openActivity({ content: byEar, template: "keyboardFretboard" });

    await expect.element(pianoKey("C")).toHaveAttribute("aria-pressed", "false");

    const letter = noteCenter("C");

    await pianoKey("C").click();

    await expect.element(pianoKey("C")).toHaveAttribute("aria-pressed", "true");
    expect(noteCenter("C")).toStrictEqual(letter);
  });

  it("keyboard: adding a note without taking one away isn't minor", async () => {
    openActivity({ template: "keyboardFretboard" });
    await pianoKey("E flat").click();

    await expect.element(page.getByText("On the keys: C, E flat, E, G")).toBeInTheDocument();

    await checkActivity();
    await expectVerdict("Not quite");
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

    await page.getByRole("button", { name: "Play the melody" }).click();

    await expect.element(page.getByText(/^Bar \d of 4$/u)).toBeVisible();

    await page.getByRole("button", { name: "Stop" }).click();
    await page.getByRole("radio", { name: "By steps" }).click();
    await checkActivity();
    await expectVerdict("Correct!");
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

  it("notation: on a phone the tab wraps two bars a line, each line with its fret numbers", async () => {
    await atViewport(PHONE, async () => {
      openActivity({ template: "notationPlayer" });
      await page.getByRole("radio", { name: "Guitar frets" }).click();

      await expect
        .poll(() => document.querySelectorAll(".abcjs-l1 .abcjs-tab-number").length)
        .toBeGreaterThan(0);
    });
  });

  it("keeps the piano keys in place when checking a sound on a phone", async () => {
    await atViewport(PHONE, async () => {
      openActivity({ content: byEar, template: "keyboardFretboard" });
      await focusOn(pianoKey("C"));
      await press("Space");
      await focusOn(pianoKey("G"));
      await press("Space");

      const top = keysTop();
      await checkActivity();
      await expectVerdict("Correct!");

      expect(keysTop()).toBeCloseTo(top, 0);
    });
  });

  it("keyboard by ear: the sound isn't named until the notes heard are found", async () => {
    openActivity({ content: byEar, template: "keyboardFretboard" });

    await expect.element(page.getByText("Your notes", { exact: true })).toBeVisible();
    await expect.element(page.getByText("2 notes", { exact: true })).not.toBeInTheDocument();
    await expect.element(pianoKey("C")).toHaveAttribute("aria-pressed", "false");

    await page.getByRole("button", { name: "Play the sound" }).click();
    await pianoKey("C").click();
    await pianoKey("G").click();
    await checkActivity();
    await expectVerdict("Correct!");

    await expect.element(page.getByText("2 notes", { exact: true })).toBeVisible();
  });

  it("keyboard by ear: a learner who can't listen reads its notes for the rest of the day", async () => {
    const descending = {
      ...byEar,
      fields: { ...byEar.fields, target: { kind: "notes", notes: ["G", "C"] } },
    };

    const first = openActivity({ content: descending, template: "keyboardFretboard" });
    await page.getByRole("button", { name: "I can't listen now" }).click();

    await expect.element(page.getByRole("button", { name: "I can listen now" })).toHaveFocus();
    await expect.element(page.getByText("The sound plays: G, C").first()).toBeVisible();

    await expectCount(page.getByRole("button", { name: "Play the sound" }), 0);

    first.unmount();
    openActivity({ content: descending, template: "keyboardFretboard" });

    await expect.element(page.getByText("The sound plays: G, C").first()).toBeVisible();

    await page.getByRole("button", { name: "I can listen now" }).click();

    await expect.element(page.getByRole("button", { name: "Play the sound" })).toBeVisible();

    await expectCount(page.getByText("The sound plays: G, C"), 0);
  });

  it("keyboard by ear: naming a chord wrong shows the chord that played", async () => {
    openActivity({ content: byEarChoice, template: "keyboardFretboard" });
    await page.getByRole("button", { name: "Play the sound" }).click();
    await page.getByRole("radio", { name: /A major chord/u }).click();
    await checkActivity();
    await expectVerdict("Not quite");

    await expect.element(page.getByText("A minor", { exact: true })).toBeVisible();
    await expect.element(page.getByRole("group", { name: "Piano keys" })).not.toBeInTheDocument();
  });

  it("keyboard: an explored chord wider than a phone shows every key it marks, each easy to tap", async () => {
    await atViewport(PHONE, async () => {
      renderLessonPlayer({
        lesson: buildLesson([exploredStep("activity-keyboardFretboard-byEarChoice")]),
      });

      await expect.element(pianoKey("A")).toHaveAttribute("aria-pressed", "true");
      expect(cutOffKeys(["A", "C", "E"])).toStrictEqual([]);

      const keys = page.getByRole("group", { name: "Piano keys" }).getByRole("button").elements();

      expect(keys.filter((key) => !tapsLandOn(key))).toStrictEqual([]);
    });
  });

  it("keyboard: a chord off the keyboard's start stays in view when the phone turns upright", async () => {
    const gMajor = {
      ...activityContentFixtures.keyboardFretboard,
      fields: {
        ...activityContentFixtures.keyboardFretboard.fields,
        start: { kind: "chord", quality: "major", root: "G" },
      },
    };

    await atViewport(PHONE_LANDSCAPE, async () => {
      openActivity({ content: gMajor, template: "keyboardFretboard" });

      await expect.element(pianoKey("B")).toHaveAttribute("aria-pressed", "true");
      expect(cutOffKeys(["D", "G", "B"])).toStrictEqual([]);

      await page.viewport(PHONE.width, PHONE.height);

      await expect.poll(() => cutOffKeys(["D", "G", "B"])).toStrictEqual([]);
    });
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

  it("guitar: a wrong chord stays on the neck as played, and Explain shows one way to play it", async () => {
    openActivity({ content: guitarChord, template: "keyboardFretboard" });
    await pickFret({ position: "Fret 3, G", string: "Low E string" });
    await pickFret({ position: "Fret 1, C", string: "B string" });
    await checkActivity();
    await expectVerdict("Not quite");

    const played = page
      .getByRole("radiogroup", { name: "B string" })
      .getByRole("radio", { name: "Fret 1, C" });

    await expect.element(played).toBeChecked();
    await expect.element(played).toBeDisabled();

    const explain = await openExplain();

    await expect.element(explain.getByText("One way to play the answer")).toBeVisible();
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

  it("keyboard: in large text on a small phone, every mark sits in its key and Check moves no key", async () => {
    document.documentElement.style.fontSize = "200%";

    onTestFinished(() => {
      document.documentElement.style.removeProperty("font-size");
    });

    await atViewport(SMALL_PHONE, async () => {
      openActivity({ template: "keyboardFretboard" });
      await focusOn(pianoKey("C"));
      await press("ArrowRight", 4);
      await press("Enter");
      await press("ArrowLeft");
      await press("Enter");

      await expect.element(pianoKey("E flat")).toHaveAttribute("aria-pressed", "true");
      expect(marksOutsideTheirKey()).toStrictEqual([]);

      const answering = keySpans();
      await focusOn(page.getByRole("button", { name: "Check" }));
      await press("Enter");
      await expectVerdict("Correct!");

      expect(marksOutsideTheirKey()).toStrictEqual([]);
      expect(keySpans()).toStrictEqual(answering);

      await expect
        .element(page.getByRole("group", { name: "Piano keys" }))
        .toHaveAttribute("tabindex", "0");
    });
  });

  it("keyboard: when the keys scroll, nothing covers the keys in view, so every one can be pressed where it is", async () => {
    document.documentElement.style.fontSize = "200%";

    onTestFinished(() => {
      document.documentElement.style.removeProperty("font-size");
    });

    await atViewport(TALL_SMALL_PHONE, async () => {
      openActivity({ template: "keyboardFretboard" });

      await expect.element(pianoKey("C")).toBeVisible();
      expect(cutOffKeys(["C", "D", "E", "F", "G", "A", "B"])).not.toStrictEqual([]);
      expect(pointsOffTheKeys()).toStrictEqual([]);
    });
  });
});
