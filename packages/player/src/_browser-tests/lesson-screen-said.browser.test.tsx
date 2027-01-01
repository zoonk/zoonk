import { holdMicrophone } from "@zoonk/ui/lib/audio-session";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { page } from "vitest/browser";
import { press } from "../_test-utils/activity-player";
import { atViewport } from "../_test-utils/browser-viewport";
import { tabTo } from "../_test-utils/keyboard";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { shownText } from "../_test-utils/shown-text";
import { type PlayableLibraryStep } from "../lesson/lesson-player-types";
import { buildLesson } from "../preview/preview-lesson";
import { contentStep, explanationStep, languageStep, teachingStep } from "../preview/preview-steps";

const WELL_PAST_FOCUS_MS = 400;
const DESKTOP = { height: 800, width: 1280 };

const primary = page.getByRole("button", { name: /^(?:Check|Continue)/u });

function said(): string {
  return [...document.querySelectorAll('main [aria-live="polite"].sr-only')]
    .map((region) => region.textContent.trim())
    .filter(Boolean)
    .join(" | ");
}

async function continueWithKeys() {
  await tabTo(primary);
  await press("Enter");
}

function open(steps: PlayableLibraryStep[], languages?: Parameters<typeof buildLesson>[1]) {
  renderLessonPlayer({ lesson: buildLesson(steps, languages) });
}

function saidLanguages(): (string | null)[] {
  return [...document.querySelectorAll("main [aria-live].sr-only span")].map((part) =>
    part.getAttribute("lang"),
  );
}

describe("what a screen reader hears on each new screen", () => {
  it("says what the screen teaches or asks, without its code or its formula's markup, and keeps focus on the main button", async () => {
    await atViewport(DESKTOP, async () => {
      open([
        explanationStep({ text: "Electrons spread out.", title: "First idea" }),
        explanationStep({
          text: "Half is $\\frac{1}{2}$:\n\n```python\nprint(1 / 2)\n```",
          title: "Second idea",
        }),
        contentStep("check", {
          content: {
            basis: null,
            context: "An atom has a cloud.",
            options: [
              { id: "a", isCorrect: true, reason: "Yes.", text: "Electrons" },
              { id: "b", isCorrect: false, reason: "No.", text: "Protons" },
            ],
            question: "What is the cloud made of?",
          },
        }),
      ]);

      expect(said()).toBe("");

      await continueWithKeys();

      await expect.poll(said).toBe("Second idea. Half is 1 over 2:");
      await expect.element(primary).toHaveFocus();

      await press("Enter");

      await expect.poll(said).toBe("An atom has a cloud. What is the cloud made of?");
      await expect.element(primary).toHaveFocus();
    });
  });

  it("leaves out a question whose field took focus, since the field is named by it", async () => {
    await atViewport(DESKTOP, async () => {
      open([
        explanationStep({ text: "Electrons spread out.", title: "First idea" }),
        contentStep("typedAnswer", {
          content: {
            basis: null,
            context: "An atom has a cloud.",
            keyPoints: ["Electrons"],
            question: "What is the cloud made of?",
            sampleAnswer: "Electrons.",
          },
        }),
      ]);

      await continueWithKeys();

      await expect.element(page.getByRole("textbox")).toHaveFocus();
      await expect.poll(said).toBe("An atom has a cloud.");
    });
  });

  it("waits for the word's own sound, played slowly again too, then says the word and its meaning each in its language", async () => {
    await atViewport(DESKTOP, async () => {
      const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
      const sounds = play.mock.contexts as HTMLMediaElement[];

      onTestFinished(() => {
        vi.restoreAllMocks();
      });

      open(
        [
          explanationStep({ text: "Uma palavra da casa.", title: "Aluguel" }),
          languageStep("vocabulary", {}, { sound: true }),
        ],
        { language: "pt", targetLanguage: "en" },
      );

      await continueWithKeys();

      await expect.poll(() => sounds.length).toBeGreaterThan(0);

      await new Promise((resolve) => {
        setTimeout(resolve, WELL_PAST_FOCUS_MS);
      });

      expect(said()).toBe("");

      await page.getByRole("button", { name: "Play slowly" }).click();

      sounds.at(-1)?.dispatchEvent(new Event("ended"));

      await expect.poll(said).toBe("rent. aluguel.");

      expect(saidLanguages()).toStrictEqual(["en", "pt"]);
    });
  });

  it("says nothing to a microphone that opened as the screen arrived", async () => {
    await atViewport(DESKTOP, async () => {
      open([
        explanationStep({ text: "Electrons spread out.", title: "First idea" }),
        explanationStep({ text: "They form a cloud.", title: "Second idea" }),
      ]);

      await tabTo(primary);
      onTestFinished(holdMicrophone());
      await press("Enter");

      await expect.element(shownText("They form a cloud.")).toBeVisible();

      await new Promise((resolve) => {
        setTimeout(resolve, WELL_PAST_FOCUS_MS);
      });

      expect(said()).toBe("");
    });
  });

  it("says an explanation the learner asked for before the lesson's first question", async () => {
    await atViewport(DESKTOP, async () => {
      open([
        teachingStep("typedAnswer"),
        explanationStep({ text: "Electrons spread out.", title: "First idea" }),
      ]);

      await page.getByRole("button", { name: "Explain first" }).click();

      await expect.poll(said).toBe("First idea. Electrons spread out.");
    });
  });

  it("says which of a grammar tip's sentences is wrong, each in the language it teaches", async () => {
    await atViewport(DESKTOP, async () => {
      open(
        [
          explanationStep({ text: "Uma dica vem aí.", title: "Antes" }),
          explanationStep({
            text: "Use “a” antes de consoante.",
            tip: {
              language: "en",
              steps: [
                {
                  mistake: "I rent an house.",
                  parts: [{ text: "I rent " }, { mark: true, text: "a" }, { text: " house." }],
                  text: "Use “a” antes de consoante",
                  translation: "Eu alugo uma casa.",
                },
              ],
            },
            title: "A ou an",
          }),
        ],
        { language: "pt", targetLanguage: "en" },
      );

      await continueWithKeys();

      await expect
        .poll(said)
        .toBe(
          "A ou an. Use “a” antes de consoante. Wrong. I rent an house. Correct version. I rent a house. Eu alugo uma casa.",
        );

      expect(saidLanguages()).toStrictEqual(["pt", "pt", null, "en", null, "en", "pt"]);
    });
  });
});
