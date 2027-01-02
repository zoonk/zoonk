import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { expectAccessibleScreen } from "../_test-utils/accessibility";
import { atViewport } from "../_test-utils/browser-viewport";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { chooseScreenOption } from "../_test-utils/screen-options";
import { buildLesson } from "../preview/preview-lesson";
import { contentStep, inlineImage } from "../preview/preview-steps";

const clip = (name: string) => `https://clips.example/${name}.mp3`;

const OPTIONS = [
  { id: "a", isCorrect: false, name: "a chair", reason: "A chair stays where you put it." },
  { id: "b", isCorrect: true, name: "a duck", reason: "A duck swims." },
] as const;

function questionStep() {
  return {
    ...contentStep("check", {
      content: {
        basis: null,
        heard: {},
        options: OPTIONS.map(({ id, isCorrect, name, reason }) => ({
          id,
          isCorrect,
          picture: { alt: name, prompt: name },
          reason,
          text: name,
        })),
        question: "Which one swims?",
      },
      optionPictures: Object.fromEntries(
        OPTIONS.map(({ id, name }) => [id, inlineImage({ alt: name, kind: "option" })]),
      ),
    }),
    voice: {
      audioUrl: clip("question"),
      options: Object.fromEntries(
        OPTIONS.map(({ id }) => [
          id,
          { audioUrl: clip(`name-${id}`), reasonAudioUrl: clip(`reason-${id}`) },
        ]),
      ),
    },
  };
}

/** What a child hears, in order. */
function listen(): string[] {
  const heard: string[] = [];

  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function play(
    this: HTMLMediaElement,
  ) {
    const name = /clips\.example\/(?<name>.+)\.mp3/u.exec(this.src)?.groups?.name;
    heard.push(...(name ? [name] : []));
    return Promise.resolve();
  });

  return heard;
}

const answer = (name: string) => page.getByRole("radio", { exact: true, name });
const check = page.getByRole("button", { exact: true, name: "Check" });

describe("a lesson for a child who doesn't read yet", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("says the question, what's touched and why, and keeps the answer after a first miss", async () => {
    const heard = listen();
    renderLessonPlayer({ lesson: buildLesson([questionStep()]) });

    await expect.poll(() => heard.at(-1)).toBe("question");

    await answer("a chair").click();

    await expect.poll(() => heard.at(-1)).toBe("name-a");

    await check.click();

    await expect.poll(() => heard.at(-1)).toBe("reason-a");

    await expect.element(answer("a chair")).toHaveAttribute("data-result", "wrong");
    await expect.element(answer("a duck")).not.toHaveAttribute("data-result");

    // Another answer is touched with nothing pressed in between.
    await answer("a duck").click();

    await expect.poll(() => heard.at(-1)).toBe("name-b");

    await check.click();

    await expect.poll(() => heard.at(-1)).toBe("reason-b");
    await expect.element(answer("a duck")).toHaveAttribute("data-result", "right");

    await page.getByRole("button", { name: "Listen again" }).click();

    await expect.poll(() => heard.filter((name) => name === "reason-b")).toHaveLength(2);
  });

  it("names an answer whose picture didn't come, and asks for it again by itself", async () => {
    listen();
    const step = questionStep();
    const failed = vi.fn<(event: Event) => void>();
    document.addEventListener("error", failed, true);

    const [lost, came] = OPTIONS.map(({ id, name }) => ({
      id,
      image: inlineImage({ alt: name, kind: "option" }),
    }));

    const optionPictures = {
      ...(lost && { [lost.id]: { ...lost.image, url: "/lost.png" } }),
      ...(came && { [came.id]: came.image }),
    };

    renderLessonPlayer({ lesson: buildLesson([{ ...step, optionPictures }]) });

    await expect.element(answer("a chair").getByText("a chair").first()).toBeVisible();
    await expect.element(answer("a duck").getByText("a duck")).toHaveClass("sr-only");
    await expect.poll(() => failed.mock.calls.length, { timeout: 8000 }).toBeGreaterThan(1);

    document.removeEventListener("error", failed, true);
  });

  it("shows nothing to read, and all of it when nobody can listen", async () => {
    await atViewport({ height: 640, width: 360 }, async () => {
      listen();
      renderLessonPlayer({ lesson: buildLesson([questionStep()]) });
      const question = page.getByRole("heading", { name: "Which one swims?" });

      await expect.element(question).toHaveClass("sr-only");

      await expectAccessibleScreen("a question that's heard");

      await chooseScreenOption("I can’t listen now");

      await expect.element(question).not.toHaveClass("sr-only");

      await answer("a chair").click();
      await check.click();

      await expect
        .element(page.getByRole("heading", { name: "A chair stays where you put it." }))
        .toBeVisible();
    });
  });
});
