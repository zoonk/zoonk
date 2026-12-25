import { type ServedPlays } from "@zoonk/learn/listening/listening-player";
import { ListeningStimulus } from "@zoonk/learn/listening/listening-stimulus";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { commands, page, userEvent } from "vitest/browser";
import { render } from "../_test-utils/render";
import { wavClip } from "../_test-utils/speech-clips";

declare module "vitest/browser" {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- Only an interface merges.
  interface BrowserCommands {
    dropRecording: (path: string) => Promise<void>;
    serveRecording: (path: string, base64: string) => Promise<void>;
  }
}

const PLAY_TIMEOUT = 5000;
const REFUSAL = "You can’t play it again. A mock exam follows the real exam’s rules.";

function toneUrl(seconds: number): string {
  return URL.createObjectURL(wavClip(seconds));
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

function MockRecording({
  limit,
  played: initial = 0,
  record,
  url,
}: {
  limit: number;
  played?: number;
  record: ServedPlays["record"];
  url: string;
}) {
  const [played, setPlayed] = useState(initial);

  const mock = {
    limit,
    played,
    record: async () => {
      setPlayed((count) => count + 1);
      return record();
    },
  };

  return <ListeningStimulus mock={mock} set={setView(url)} />;
}

const audio = () => document.querySelector("audio");
const play = () => page.getByRole("button", { name: "Play the recording" });
const again = () => page.getByRole("button", { name: "Play it again" });
const playing = () => page.getByRole("button", { name: "Playing" });
const refusal = () => page.getByText(REFUSAL);

describe("a recording in practice", () => {
  it("pauses, goes on from there and plays past the exam's limit", async () => {
    render(<ListeningStimulus set={setView(toneUrl(1.5))} />);

    await play().click();

    await expect.poll(() => audio()?.currentTime ?? 0).toBeGreaterThan(0.2);

    await page.getByRole("button", { name: "Pause" }).click();

    const pausedAt = audio()?.currentTime ?? 0;

    expect(pausedAt).toBeGreaterThan(0.2);

    await play().click();

    expect(audio()?.currentTime).toBeGreaterThanOrEqual(pausedAt);

    await expect.poll(() => audio()?.ended, { timeout: PLAY_TIMEOUT }).toBe(true);

    await play().click();

    await expect.element(page.getByRole("button", { name: "Pause" })).toBeVisible();
    await expect.element(refusal()).not.toBeInTheDocument();
  });
});

describe("a recording's line", () => {
  it("goes back to hear a line again in practice, and only shows the time in a mock", async () => {
    const { unmount } = render(<ListeningStimulus set={setView(toneUrl(3))} />);
    const line = page.getByRole("slider", { name: "Booking a hall" });

    await play().click();

    await expect.poll(() => audio()?.currentTime ?? 0).toBeGreaterThan(0.2);

    await page.getByRole("button", { name: "Pause" }).click();
    line.element().focus();
    await userEvent.keyboard("{Home}");

    await expect.poll(() => audio()?.currentTime).toBe(0);
    await expect.element(line).toHaveAttribute("aria-valuetext", "0:00 of 0:03");

    unmount();
    render(<MockRecording limit={1} record={vi.fn(async () => true)} url={toneUrl(3)} />);

    await expect.element(play()).toBeVisible();
    await expect.element(line).not.toBeInTheDocument();
  });
});

describe("a recording in a mock", () => {
  it("never pauses, and says why it can't play once the exam's plays are used", async () => {
    const record = vi.fn(async () => true);
    render(<MockRecording limit={2} record={record} url={toneUrl(0.4)} />);

    await play().click();

    await expect.element(playing()).toBeDisabled();
    await expect.element(again(), { timeout: PLAY_TIMEOUT }).toBeEnabled();

    await again().click();

    await expect.element(playing()).toBeDisabled();
    await expect.element(again(), { timeout: PLAY_TIMEOUT }).toBeEnabled();
    await expect.element(refusal()).not.toBeInTheDocument();

    await again().click();

    await expect.element(refusal()).toBeVisible();
    expect(audio()?.paused).toBe(true);
    expect(record).toHaveBeenCalledTimes(2);
  });

  it("opens with the plays another tab or device used", async () => {
    const record = vi.fn(async () => true);
    render(<MockRecording limit={1} played={1} record={record} url={toneUrl(0.4)} />);

    await again().click();

    await expect.element(refusal()).toBeVisible();
    expect(record).not.toHaveBeenCalled();
  });

  it("stops a play the mock had none left for, from a page that didn't know", async () => {
    const record = vi.fn(async () => false);
    render(<MockRecording limit={1} record={record} url={toneUrl(3)} />);

    await play().click();

    await expect.element(refusal()).toBeVisible();
    expect(audio()?.paused).toBe(true);
    expect(record).toHaveBeenCalledOnce();
  });

  it("costs no play when the recording doesn't load, and plays once the connection is back", async () => {
    const record = vi.fn(async () => true);
    const url = `/dropped-recordings/${crypto.randomUUID()}.wav`;
    await commands.dropRecording(url);
    render(<MockRecording limit={1} record={record} url={url} />);

    await play().click();

    await expect
      .element(page.getByText("The recording didn’t load. Check your connection and try again."))
      .toBeVisible();

    expect(record).not.toHaveBeenCalled();

    await commands.serveRecording(url, new Uint8Array(await wavClip(0.4).arrayBuffer()).toBase64());
    await play().click();

    await expect.element(again(), { timeout: PLAY_TIMEOUT }).toBeEnabled();
    expect(record).toHaveBeenCalledOnce();
  });
});
