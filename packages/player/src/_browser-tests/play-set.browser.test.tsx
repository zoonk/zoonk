import { type LessonPlaceInput } from "@zoonk/core/lesson-player/lesson-place-contract";
import { activityAnswerSchema } from "@zoonk/core/library/activities/activity-answer-schema";
import { playFieldsSchema } from "@zoonk/core/library/instruments/play-contract";
import { scorePlay } from "@zoonk/core/library/instruments/score-play";
import { activityContentFixtures, playedAnswers } from "@zoonk/testing/fixtures/activity-contents";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { page } from "vitest/browser";
import { renderLearnScreen } from "../_test-utils/learn-screen";
import { BLOCK } from "../_test-utils/question-block";
import {
  buildAdapters,
  lessonPlace,
  renderLessonPlayer,
  runAnswer,
  startedRun,
} from "../_test-utils/render-lesson-player";
import { PlayBlock } from "../activities/play/play-block";
import { readPlayWork } from "../activities/play/play-progress";
import { LessonPlayerShell } from "../lesson/lesson-player-shell";
import { buildLesson } from "../preview/preview-lesson";
import { activityStep, explanationStep } from "../preview/preview-steps";

const voice = { start: vi.fn(), stop() {} };
const sounds = vi.hoisted(() => ({ loading: Promise.resolve(null) }));

vi.mock("../activities/_utils/instrument-voice", () => ({
  getVoice: async () => {
    await sounds.loading;
    return voice;
  },
}));

const { play } = activityContentFixtures;

const oneNote = {
  ...play,
  fields: {
    instrument: "piano",
    parts: [
      {
        beatsPerBar: 4,
        key: "three-notes/down",
        pace: "free",
        steps: [{ beats: 1, sound: { kind: "note", note: "E4" } }],
        tempo: 160,
        times: 1,
        tonality: "C",
        view: "blocks",
      },
    ],
  },
};

const lesson = buildLesson([activityStep({ content: oneNote })]);

function openSet({
  adapters = buildAdapters(lesson),
  place,
}: { adapters?: ReturnType<typeof buildAdapters>; place?: LessonPlaceInput["place"] } = {}) {
  return renderLessonPlayer({ adapters, children: <LessonPlayerShell />, lesson, place });
}

/** A silent microphone, so nothing here depends on the machine's own. */
function lendMicrophone() {
  const tracks: MediaStreamTrack[] = [];

  vi.spyOn(navigator.mediaDevices, "getUserMedia").mockImplementation(() => {
    const { stream } = new AudioContext().createMediaStreamDestination();
    tracks.push(...stream.getAudioTracks());
    return Promise.resolve(stream);
  });

  return {
    readTracks: () => tracks.map((track) => track.readyState),
    takeAway: () => tracks.at(-1)?.dispatchEvent(new Event("ended")),
  };
}

/** Safari's `navigator.audioSession`, which Chromium lacks. */
function lendAudioSession() {
  const session = { type: "auto" };
  Object.defineProperty(navigator, "audioSession", { configurable: true, value: session });
  onTestFinished(() => void Reflect.deleteProperty(navigator, "audioSession"));
  return session;
}

const press = (name: string) => page.getByRole("button", { exact: true, name }).click();

describe("a set on a real instrument", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("says nothing is recorded until a set has listened on this device", async () => {
    const note = page.getByText("Nothing is recorded");
    lendMicrophone();
    const first = openSet();

    await expect.element(note).toBeVisible();

    await press("Start");
    await press("Pause");
    first.unmount();
    openSet();

    await expect.element(page.getByRole("button", { exact: true, name: "Start" })).toBeVisible();
    expect(note.elements()).toHaveLength(0);
  });

  it("lets go of the microphone on a pause and on leaving", async () => {
    const { readTracks } = lendMicrophone();
    const screen = openSet();

    await press("Start");

    await expect.poll(readTracks).toStrictEqual(["live"]);

    await press("Pause");

    await expect.poll(readTracks).toStrictEqual(["ended"]);

    await press("Continue");

    await expect.poll(readTracks).toStrictEqual(["ended", "live"]);

    screen.unmount();

    await expect.poll(readTracks).toStrictEqual(["ended", "ended"]);
  });

  it("sounds with an iPhone's silent switch on, without losing the microphone", async () => {
    const session = lendAudioSession();
    const { readTracks } = lendMicrophone();
    const ask = vi.spyOn(navigator.mediaDevices, "getUserMedia");
    const lend = ask.getMockImplementation()!;

    // Safari refuses the microphone to a page set to play.
    ask.mockImplementation((constraints) =>
      session.type === "playback"
        ? Promise.reject(new DOMException("Not compatible", "InvalidStateError"))
        : lend(constraints),
    );

    const screen = openSet();
    await press("Start");

    await expect.poll(readTracks).toStrictEqual(["live"]);
    expect(session.type).toBe("auto");

    await press("Pause");

    await expect.poll(() => session.type).toBe("playback");

    await press("Continue");

    await expect.poll(readTracks).toStrictEqual(["ended", "live"]);

    screen.unmount();

    await expect.poll(() => session.type).toBe("auto");
  });

  it("never sounds a note after its screen was left", async () => {
    const { promise, resolve } = Promise.withResolvers<null>();
    sounds.loading = promise;
    voice.start.mockClear();
    const { fields, prompt, template } = play;

    const explored = buildLesson([
      explanationStep({ explore: { fields, template }, text: prompt, title: "New note" }),
      activityStep({ content: oneNote }),
    ]);

    renderLessonPlayer({
      adapters: buildAdapters(explored),
      children: <LessonPlayerShell />,
      lesson: explored,
    });

    await press("Hear it");
    await press("Continue");

    await expect.element(page.getByRole("button", { exact: true, name: "Start" })).toBeVisible();

    resolve(null);
    await promise;

    await new Promise((settle) => {
      setTimeout(settle, 50);
    });

    expect(voice.start).not.toHaveBeenCalled();
  });

  it("pauses when the device takes the microphone away", async () => {
    const { takeAway } = lendMicrophone();
    openSet();
    await press("Start");

    await expect.element(page.getByRole("button", { exact: true, name: "Pause" })).toBeVisible();

    takeAway();

    await expect.element(page.getByRole("button", { exact: true, name: "Continue" })).toBeVisible();
  });

  it("closes the microphone when the learner left while the sounds were loading", async () => {
    const { promise, resolve } = Promise.withResolvers<null>();
    sounds.loading = promise;
    const { readTracks } = lendMicrophone();
    openSet();
    await press("Start");

    await expect.poll(readTracks).toStrictEqual(["live"]);

    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    resolve(null);

    await expect.poll(readTracks).toStrictEqual(["ended"]);
  });

  it("plays along and finishes when the microphone is refused", async () => {
    vi.spyOn(navigator.mediaDevices, "getUserMedia").mockRejectedValue(
      new DOMException("Refused", "NotAllowedError"),
    );

    openSet();
    await press("Start");

    await expect.element(page.getByText("Microphone is off")).toBeVisible();

    await expect
      .element(page.getByRole("heading", { name: "You played along" }), { timeout: 10_000 })
      .toBeVisible();

    await expect.element(page.getByRole("button", { name: "Continue" })).toBeEnabled();
  });

  it("keeps a finished set that couldn't be saved, and sends it again", async () => {
    vi.spyOn(navigator.mediaDevices, "getUserMedia").mockRejectedValue(
      new DOMException("Refused", "NotAllowedError"),
    );

    const adapters = buildAdapters(lesson);
    const { checkStep } = adapters;
    const send = vi.fn(checkStep).mockRejectedValueOnce(new Error("offline"));
    openSet({ adapters: { ...adapters, checkStep: send } });
    await press("Start");

    await expect
      .element(page.getByRole("button", { exact: true, name: "Try again" }), { timeout: 10_000 })
      .toBeVisible();

    await press("Try again");

    await expect.element(page.getByRole("button", { exact: true, name: "Again" })).toBeEnabled();

    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.lastCall?.[0].answer).toStrictEqual(send.mock.calls[0]?.[0].answer);
  });

  it("opens on what was played offline, which only this device holds", async () => {
    vi.spyOn(navigator.mediaDevices, "getUserMedia").mockRejectedValue(
      new DOMException("Refused", "NotAllowedError"),
    );

    const updateLessonPlace = vi.fn((_input: LessonPlaceInput) => Promise.resolve(null));
    const checkStep = vi.fn(() => Promise.reject(new Error("offline")));

    const offline = openSet({ adapters: buildAdapters(lesson, { checkStep, updateLessonPlace }) });

    await press("Start");

    await expect
      .element(page.getByRole("button", { exact: true, name: "Try again" }), { timeout: 10_000 })
      .toBeVisible();

    offline.unmount();

    const places = updateLessonPlace.mock.calls.map(([input]) => input.place);

    openSet({
      adapters: buildAdapters(lesson, {
        updateLessonPlace: () => Promise.resolve({ status: "updated" }),
      }),
      place: places.find(({ view }) => view === "exercise"),
    });

    await expect.element(page.getByRole("heading", { name: "You played along" })).toBeVisible();
    await expect.element(page.getByRole("button", { exact: true, name: "Again" })).toBeEnabled();
  });

  it("shows the notes it heard when the lesson is opened again on another device", async () => {
    const step = activityStep({ content: play });

    const place = lessonPlace({ stepId: step.id, view: "debrief" });

    const saved = runAnswer({
      answer: { answer: activityAnswerSchema.parse(playedAnswers.byEar), kind: "activity" },
      isCorrect: false,
      stepId: step.id,
    });

    const played = buildLesson([step]);

    renderLessonPlayer({
      adapters: buildAdapters(played, {
        startLesson: () => Promise.resolve({ ...startedRun({ answers: [saved] }), place }),
      }),
      lesson: played,
      place,
      resume: [saved],
    });

    await expect.element(page.getByRole("heading", { name: "What you played" })).toBeVisible();
    await expect.element(page.getByText("6 of 6 heard")).toBeInTheDocument();
    await expect.element(page.getByText("6 of 8 heard")).toBeInTheDocument();
  });

  it("sends a learner's latest sound as they leave, without a request for each one", async () => {
    vi.spyOn(navigator.mediaDevices, "getUserMedia").mockRejectedValue(
      new DOMException("Refused", "NotAllowedError"),
    );

    const part = oneNote.fields.parts[0]!;
    const steps = Array.from({ length: 40 }).flatMap(() => part.steps);
    const fields = { ...oneNote.fields, parts: [{ ...part, steps }] };
    const long = buildLesson([activityStep({ content: { ...oneNote, fields } })]);

    const update = vi.fn((_input: LessonPlaceInput) =>
      Promise.resolve({ status: "updated" as const }),
    );

    const screen = renderLessonPlayer({
      adapters: buildAdapters(long, { updateLessonPlace: update }),
      children: <LessonPlayerShell />,
      lesson: long,
    });

    const played = () =>
      readPlayWork(update.mock.lastCall?.[0].place.draft?.work)?.marks[0]?.length ?? 0;

    await press("Start");

    await expect.poll(() => localStorage.length, { timeout: 5000 }).toBeGreaterThan(0);

    await new Promise((resolve) => {
      setTimeout(resolve, 3000);
    });

    expect(played()).toBeLessThan(3);

    screen.unmount();

    await expect.poll(played).toBeGreaterThan(5);
    expect(update.mock.calls.length).toBeLessThan(5);
  });
});

describe("a practice on a real instrument", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps the finished set while it's played again", async () => {
    lendMicrophone();
    const score = scorePlay(playFieldsSchema.parse(oneNote.fields));

    const open = () =>
      renderLearnScreen(
        score && (
          <PlayBlock
            block={BLOCK}
            buddy={null}
            continueSession={vi.fn()}
            exitHref="/today"
            finish={vi.fn()}
            leftHanded={false}
            saveLeftHanded={vi.fn()}
            score={score}
            title="Practice"
          />
        ),
      );

    const first = open();
    await press("No microphone");

    await expect
      .element(page.getByRole("heading", { name: "You played along" }), { timeout: 10_000 })
      .toBeVisible();

    await press("Again");
    await press("Pause");
    first.unmount();
    open();

    await expect.element(page.getByRole("heading", { name: "You played along" })).toBeVisible();
  });
});
