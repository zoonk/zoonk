import { act } from "@testing-library/react";
import { StoryHostProvider } from "@zoonk/learn/session/story/story-host";
import { Toaster } from "@zoonk/ui/components/toast";
import { type SoundName, vibrationPattern } from "@zoonk/ui/lib/sounds";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "../_test-utils/render";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { wavClip } from "../_test-utils/speech-clips";
import { buildLesson, localAdapters } from "../preview/preview-lesson";
import { explanationStep, languageStep, teachingStep } from "../preview/preview-steps";

const RIGHT_OPTION = "Where the electron is most likely to be found";
const WRONG_OPTION = "The electron's exact path";

/** Each sound's clip has its own length, which is how a played buffer says which sound it was. */
const CLIP_MS: Partial<Record<SoundName, number>> = { done: 40, miss: 30, right: 20, select: 10 };

function soundOf(source: unknown): string | undefined {
  const seconds = source instanceof AudioBufferSourceNode ? (source.buffer?.duration ?? 0) : 0;
  return Object.entries(CLIP_MS).find(([, length]) => length === Math.round(seconds * 1000))?.[0];
}

function clipFor(url: string): Blob | null {
  const name = /\/sounds\/(?<name>\w+)\.wav$/u.exec(url)?.groups?.name;
  const ms = Object.entries(CLIP_MS).find(([sound]) => sound === name)?.[1];
  return ms ? wavClip(ms / 1000) : null;
}

/**
 * The player package serves no sound files, so each clip is answered here. A pick's tick is left
 * out of what was heard: it is dropped when its clip isn't decoded yet, which a test can't time.
 */
function listen() {
  const realFetch = globalThis.fetch;

  vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const clip = typeof input === "string" ? clipFor(input) : null;
    return clip ? Promise.resolve(new Response(clip)) : realFetch(input, init);
  });

  const starts = vi.spyOn(AudioBufferSourceNode.prototype, "start");
  const vibrate = vi.spyOn(navigator, "vibrate");

  return {
    felt: () => vibrate.mock.calls.map(([pattern]) => pattern),
    heard: () =>
      starts.mock.contexts.map((source) => soundOf(source)).filter((name) => name !== "select"),
  };
}

function lesson() {
  return buildLesson([
    teachingStep("check"),
    explanationStep({ text: "An orbital describes probability.", title: "Orbitals" }),
  ]);
}

describe("lesson sounds", () => {
  let moments: ReturnType<typeof listen>;

  beforeEach(() => {
    moments = listen();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("answers a pick and a right answer once each, and stays quiet when Previous returns to it", async () => {
    renderLessonPlayer({ lesson: lesson(), soundsEnabled: true });

    await page.getByRole("radio", { name: RIGHT_OPTION }).click();

    expect(moments.felt()).toStrictEqual([vibrationPattern("select")]);

    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByRole("status").filter({ hasText: "Correct!" })).toBeVisible();
    await expect.poll(() => moments.heard()).toStrictEqual(["right"]);
    expect(moments.felt()).toStrictEqual([vibrationPattern("select"), vibrationPattern("right")]);

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: "Orbitals" })).toBeVisible();

    await page.getByRole("button", { name: "Previous screen" }).click();

    await expect.element(page.getByRole("status").filter({ hasText: "Correct!" })).toBeVisible();

    expect(moments.heard()).toStrictEqual(["right"]);
    expect(moments.felt()).toHaveLength(2);
  });

  it("places words from the word bank without the pick's tick", async () => {
    renderLessonPlayer({
      lesson: buildLesson([languageStep("reading"), teachingStep("summary")], {
        language: "pt",
        targetLanguage: "en",
      }),
      soundsEnabled: true,
    });

    const bank = page.getByRole("group", { name: "Word bank" });

    await bank.getByRole("button", { exact: true, name: "how" }).click();
    await bank.getByRole("button", { exact: true, name: "much" }).click();

    await expect
      .element(page.getByRole("button", { name: "Position 2: much. Remove." }))
      .toBeVisible();

    expect(moments.felt()).toStrictEqual([]);
  });

  it("restores the saved choice when the server refuses a sound change", async () => {
    const steps = lesson();
    const saveSounds = vi.fn(async (enabled: boolean) => !enabled).mockResolvedValueOnce(false);

    render(<Toaster />);

    renderLessonPlayer({
      adapters: buildAdapters(steps, { saveSounds }),
      lesson: steps,
      soundsEnabled: true,
    });

    await page.getByRole("button", { name: "Screen options" }).click();
    const sounds = page.getByRole("menuitemcheckbox", { name: "Sounds" });
    await sounds.click();

    await expect.element(sounds).toBeChecked();

    await expect
      .poll(() => document.querySelector("[data-slot=toast-title]")?.textContent)
      .toBe("That didn’t save. Try again.");

    await sounds.click();

    await expect.element(sounds).not.toBeChecked();
    expect(saveSounds.mock.calls).toStrictEqual([[false], [false]]);
  });

  it("keeps a late sound failure off the page opened after the lesson", async () => {
    const steps = lesson();
    const save = Promise.withResolvers<boolean>();
    const saveSounds = vi.fn(() => save.promise);
    render(<Toaster />);

    const view = renderLessonPlayer({
      adapters: buildAdapters(steps, { saveSounds }),
      lesson: steps,
      soundsEnabled: true,
    });

    await page.getByRole("button", { name: "Screen options" }).click();
    await page.getByRole("menuitemcheckbox", { name: "Sounds" }).click();

    expect(saveSounds).toHaveBeenCalledExactlyOnceWith(false);

    view.unmount();

    await act(async () => {
      save.resolve(false);
      await save.promise;
    });

    expect(document.querySelector("[data-slot=toast-title]")).toBeNull();
  });

  it("turns the sounds off from the lesson's menu, keeps the haptic and saves the choice", async () => {
    const saveSounds = vi.fn(() => Promise.resolve(true));
    const steps = lesson();

    renderLessonPlayer({
      adapters: buildAdapters(steps, { saveSounds }),
      lesson: steps,
      soundsEnabled: true,
    });

    await page.getByRole("button", { name: "Screen options" }).click();

    const sounds = page.getByRole("menuitemcheckbox", { name: "Sounds" });

    await expect.element(sounds).toBeChecked();

    await sounds.click();

    await expect.element(sounds).not.toBeChecked();
    expect(saveSounds).toHaveBeenCalledExactlyOnceWith(false);

    await userEvent.keyboard("{Escape}");
    await page.getByRole("radio", { name: WRONG_OPTION }).click();
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByRole("status").filter({ hasText: "Not quite" })).toBeVisible();

    expect(moments.felt()).toContainEqual(vibrationPattern("miss"));
    expect(moments.heard()).toStrictEqual([]);
  });

  it("passes the live Sounds choice to the award story while the preference is saving", async () => {
    const steps = buildLesson([teachingStep("check")]);
    const local = localAdapters(steps);
    const save = Promise.withResolvers<null>();

    const completionProviders = vi.fn((story: React.ReactNode, soundsEnabled: boolean) => (
      <StoryHostProvider
        host={{
          certificatePath: () => "/certificate",
          markCertificateShown: vi.fn(),
          markMilestoneShown: vi.fn(),
          soundsEnabled,
        }}
      >
        {story}
      </StoryHostProvider>
    ));

    renderLessonPlayer({
      adapters: buildAdapters(steps, {
        completeLesson: async (input) => {
          const result = await local.completeLesson(input);

          return result.status === "completed"
            ? {
                ...result,
                completion: {
                  ...result.completion,
                  story: {
                    beats: [
                      {
                        brainPower: 10,
                        correct: 1,
                        id: "done",
                        kind: "done",
                        netScore: null,
                        stage: null,
                        taskKind: "learn",
                        total: 1,
                      },
                      {
                        id: "milestone",
                        key: "orange",
                        kind: "milestone",
                        milestoneId: "belt",
                        milestoneKind: "belt",
                        shownAt: null,
                      },
                    ],
                    completionId: "2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4aff",
                    version: 1,
                  },
                },
              }
            : result;
        },
        saveSounds: async () => {
          await save.promise;
          return true;
        },
      }),
      lesson: steps,
      slots: { completionProviders },
      soundsEnabled: true,
    });

    try {
      await page.getByRole("button", { name: "Screen options" }).click();
      await page.getByRole("menuitemcheckbox", { name: "Sounds" }).click();
      await userEvent.keyboard("{Escape}");
      await page.getByRole("radio", { name: RIGHT_OPTION }).click();
      await page.getByRole("button", { name: /^Check/u }).click();
      await page.getByRole("button", { name: /^Continue/u }).click();

      await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();

      await page.getByRole("button", { name: /^Continue/u }).click();

      await expect.element(page.getByRole("heading", { name: "Orange belt!" })).toBeVisible();

      expect(completionProviders).toHaveBeenLastCalledWith(expect.anything(), false);
      expect(moments.heard()).toStrictEqual([]);
    } finally {
      save.resolve(null);
    }
  });
});
