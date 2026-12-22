import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { LessonPlayerShell } from "../lesson/lesson-player-shell";
import { buildLesson } from "../preview/preview-lesson";
import { activityStep } from "../preview/preview-steps";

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

function openSet() {
  return renderLessonPlayer({
    children: <LessonPlayerShell />,
    lesson: buildLesson([activityStep({ content: oneNote })]),
  });
}

/** A silent microphone, so nothing here depends on the machine's own. */
function lendMicrophone() {
  const tracks: MediaStreamTrack[] = [];

  vi.spyOn(navigator.mediaDevices, "getUserMedia").mockImplementation(() => {
    const { stream } = new AudioContext().createMediaStreamDestination();
    tracks.push(...stream.getAudioTracks());
    return Promise.resolve(stream);
  });

  return () => tracks.map((track) => track.readyState);
}

const press = (name: string) => page.getByRole("button", { exact: true, name }).click();

describe("a set on a real instrument", () => {
  afterEach(() => vi.restoreAllMocks());

  it("lets go of the microphone on a pause and on leaving", async () => {
    const readTracks = lendMicrophone();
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
});
