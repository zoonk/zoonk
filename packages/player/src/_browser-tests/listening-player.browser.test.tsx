import { ListeningPlayer } from "@zoonk/learn/listening/listening-player";
import { ListeningStimulus } from "@zoonk/learn/listening/listening-stimulus";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "../_test-utils/render";
import { wavClip } from "../_test-utils/speech-clips";

const PLAY_TIMEOUT = 5000;

function toneUrl(seconds: number): string {
  return URL.createObjectURL(wavClip(seconds));
}

const RECORDING_URL = toneUrl(0.4);

function Recording({
  onPlayed,
  played: initial = 0,
  plays,
  url = RECORDING_URL,
}: {
  onPlayed: () => void;
  played?: number;
  plays: number | null;
  url?: string;
}) {
  const [played, setPlayed] = useState(initial);

  return (
    <ListeningPlayer
      durationMs={400}
      onPlayed={() => {
        onPlayed();
        setPlayed((count) => count + 1);
      }}
      played={played}
      plays={plays}
      title="Booking a hall"
      url={url}
    />
  );
}

const recording = () => page.getByRole("region", { name: "Recording" });

describe("listening recordings", () => {
  it("plays twice, never pausing, then has nothing left to play", async () => {
    const onPlayed = vi.fn();
    render(<Recording onPlayed={onPlayed} plays={2} url={toneUrl(0.5)} />);

    await expect.element(recording().getByText("Booking a hall")).toBeVisible();
    await expect.element(page.getByText(/You hear it twice, like in the exam/u)).toBeVisible();

    await page.getByRole("button", { name: "Play the recording" }).click();

    await expect
      .element(page.getByText("Playing. It doesn't pause, like in the exam."))
      .toBeVisible();

    await expect.element(page.getByRole("button", { name: "Playing" })).toBeDisabled();
    expect(onPlayed).toHaveBeenCalledOnce();

    await expect
      .element(page.getByText("You can listen one more time."), { timeout: PLAY_TIMEOUT })
      .toBeVisible();

    await page.getByRole("button", { name: "Play it again" }).click();

    await expect
      .element(page.getByText("You've used every play. Answer from what you heard."), {
        timeout: PLAY_TIMEOUT,
      })
      .toBeVisible();

    await expect.element(page.getByRole("button", { name: "Play it again" })).toBeDisabled();
    expect(onPlayed).toHaveBeenCalledTimes(2);
  });

  it("costs no play when the recording doesn't load, and can be tried again", async () => {
    const onPlayed = vi.fn();
    render(<Recording onPlayed={onPlayed} plays={1} url="/missing-recording.mp3" />);

    await page.getByRole("button", { name: "Play the recording" }).click();

    await expect
      .element(page.getByText("The recording didn't load. Check your connection and try again."))
      .toBeVisible();

    await expect.element(page.getByRole("button", { name: "Play the recording" })).toBeEnabled();
    expect(onPlayed).not.toHaveBeenCalled();
  });

  it("plays and pauses freely in review, without counting plays", async () => {
    const onPlayed = vi.fn();
    render(<Recording onPlayed={onPlayed} plays={null} url={toneUrl(3)} />);

    await expect.element(page.getByText("Listen again as often as you like.")).toBeVisible();

    await page.getByRole("button", { name: "Play the recording" }).click();
    await page.getByRole("button", { name: "Pause" }).click();

    await expect.element(page.getByRole("button", { name: "Play the recording" })).toBeEnabled();
    expect(onPlayed).not.toHaveBeenCalled();
  });
});

const PLAYING = "Playing. It doesn't pause, like in the exam.";
const USED_UP = "You've used every play. Answer from what you heard.";

const RESTARTED =
  "The recording stopped before the end, so you can play it once more from the start.";

function cutOff() {
  document.querySelector("audio")?.pause();
}

function setView(url: string) {
  return {
    audio: { durationMs: 400, url },
    plays: 1 as const,
    task: "Part 1: a conversation between two people in an everyday social context",
    title: "Booking a hall",
    transcript: null,
  };
}

describe("a set's recording", () => {
  it("keeps its play limit across the set's questions, each of which shows it", async () => {
    const playsKey = crypto.randomUUID();
    const view = setView(toneUrl(0.4));
    const { unmount } = render(<ListeningStimulus set={view} playsKey={playsKey} />);

    await expect.element(page.getByText(view.task)).toBeVisible();

    await page.getByRole("button", { name: "Play the recording" }).click();

    await expect
      .element(page.getByText("You've used every play. Answer from what you heard."), {
        timeout: PLAY_TIMEOUT,
      })
      .toBeVisible();

    unmount();
    render(<ListeningStimulus set={view} playsKey={playsKey} />);

    await expect.element(page.getByRole("button", { name: "Play it again" })).toBeDisabled();
  });

  it("starts with every play when the same recording is asked again elsewhere", async () => {
    const view = setView(toneUrl(0.4));
    const { unmount } = render(<ListeningStimulus set={view} playsKey={`block-1:${view.title}`} />);

    await page.getByRole("button", { name: "Play the recording" }).click();

    await expect.element(page.getByText(USED_UP), { timeout: PLAY_TIMEOUT }).toBeVisible();

    unmount();
    render(<ListeningStimulus set={view} playsKey={`block-2:${view.title}`} />);

    await expect.element(page.getByRole("button", { name: "Play the recording" })).toBeEnabled();
    await expect.element(page.getByText(USED_UP)).not.toBeInTheDocument();
  });

  it("in practice, gives back a play cut off before its end, once, and says so", async () => {
    render(<ListeningStimulus practice set={setView(toneUrl(3))} playsKey={crypto.randomUUID()} />);

    await page.getByRole("button", { name: "Play the recording" }).click();

    await expect.element(page.getByText(PLAYING)).toBeVisible();

    cutOff();

    await expect.element(page.getByText(RESTARTED)).toBeVisible();

    await page.getByRole("button", { name: "Play the recording" }).click();

    await expect.element(page.getByText(PLAYING)).toBeVisible();

    cutOff();

    await expect.element(page.getByText(USED_UP)).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Play it again" })).toBeDisabled();
  });

  it("in practice, gives back a play cut off by a reload", async () => {
    const playsKey = crypto.randomUUID();
    const view = setView(toneUrl(3));
    const { unmount } = render(<ListeningStimulus practice set={view} playsKey={playsKey} />);

    await page.getByRole("button", { name: "Play the recording" }).click();

    await expect.element(page.getByText(PLAYING)).toBeVisible();

    unmount();
    render(<ListeningStimulus practice set={view} playsKey={playsKey} />);

    await expect.element(page.getByText(RESTARTED)).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Play the recording" })).toBeEnabled();
  });

  it("in a mock, counts a play cut off before its end, as the exam does", async () => {
    const playsKey = crypto.randomUUID();
    const view = setView(toneUrl(3));
    const { unmount } = render(<ListeningStimulus set={view} playsKey={playsKey} />);

    await page.getByRole("button", { name: "Play the recording" }).click();

    await expect.element(page.getByText(PLAYING)).toBeVisible();

    cutOff();

    await expect.element(page.getByText(USED_UP)).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Play it again" })).toBeDisabled();

    unmount();
    render(<ListeningStimulus set={view} playsKey={playsKey} />);

    await expect.element(page.getByText(USED_UP)).toBeVisible();
    expect(page.getByText(RESTARTED).elements()).toHaveLength(0);
  });

  it("in a mock, counts a play cut off by a reload", async () => {
    const playsKey = crypto.randomUUID();
    const view = setView(toneUrl(3));
    const { unmount } = render(<ListeningStimulus set={view} playsKey={playsKey} />);

    await page.getByRole("button", { name: "Play the recording" }).click();

    await expect.element(page.getByText(PLAYING)).toBeVisible();

    unmount();
    render(<ListeningStimulus set={view} playsKey={playsKey} />);

    await expect.element(page.getByText(USED_UP)).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Play it again" })).toBeDisabled();
  });

  it("in a mock, opens with the plays another tab or device used", async () => {
    const record = vi.fn(async () => true);

    render(
      <ListeningStimulus
        playsKey={crypto.randomUUID()}
        served={{ played: 1, record }}
        set={setView(toneUrl(0.4))}
      />,
    );

    await expect.element(page.getByText(USED_UP)).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Play it again" })).toBeDisabled();
    expect(record).not.toHaveBeenCalled();
  });

  it("in a mock, counts each play on the mock as it starts", async () => {
    const record = vi.fn(async () => true);

    render(
      <ListeningStimulus
        playsKey={crypto.randomUUID()}
        served={{ played: 0, record }}
        set={setView(toneUrl(0.4))}
      />,
    );

    await page.getByRole("button", { name: "Play the recording" }).click();

    await expect.element(page.getByText(USED_UP), { timeout: PLAY_TIMEOUT }).toBeVisible();
    expect(record).toHaveBeenCalledOnce();
  });

  it("in a mock, stops a play the mock had none left for, from a page that didn't know", async () => {
    const record = vi.fn(async () => false);

    render(
      <ListeningStimulus
        playsKey={crypto.randomUUID()}
        served={{ played: 0, record }}
        set={setView(toneUrl(3))}
      />,
    );

    await page.getByRole("button", { name: "Play the recording" }).click();

    await expect.element(page.getByText(USED_UP), { timeout: 1000 }).toBeVisible();
    expect(record).toHaveBeenCalledOnce();
    expect(document.querySelector("audio")?.paused).toBe(true);
    await expect.element(page.getByRole("button", { name: "Play it again" })).toBeDisabled();
  });
});
