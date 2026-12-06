/// <reference types="@vitest/browser-playwright" />

import { describe, expect, it } from "vitest";
import { cdp, page } from "vitest/browser";
import { atViewport } from "../_test-utils/browser-viewport";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { contentStep } from "../preview/preview-steps";

const PROGRAM = [
  "for i in range(3):",
  "    if i > 0:",
  '        print(i, "is more than zero, so the loop prints it on its own line")',
  'print("done")',
];

const fence = (language: string, lines: readonly string[]) =>
  `\`\`\`${language}\n${lines.join("\n")}\n\`\`\``;

function codeLines(block: Element): string[] {
  return [...block.querySelectorAll("[data-slot='code-line'] > div")].map(
    (line) => line.textContent ?? "",
  );
}

function noSidewaysScroll() {
  return document.documentElement.scrollWidth <= window.innerWidth;
}

type FrameTree = { childFrames?: FrameTree[]; frame: { id: string } };

function frameIds({ childFrames = [], frame }: FrameTree): string[] {
  return [frame.id, ...childFrames.flatMap((child) => frameIds(child))];
}

/**
 * What Chrome itself names each node of `role`, as a screen reader hears it. Locators compute names
 * their own way, which reads a `<wbr>` differently.
 */
async function chromeNames(role: string): Promise<string[]> {
  const session = cdp();
  const { frameTree } = await session.send("Page.getFrameTree");

  const trees = await Promise.all(
    frameIds(frameTree).map((frameId) => session.send("Accessibility.getFullAXTree", { frameId })),
  );

  return trees
    .flatMap(({ nodes }) => nodes)
    .filter((node) => !node.ignored && node.role?.value === role)
    .map((node) => String(node.name?.value ?? ""));
}

describe("code in a lesson", () => {
  it("shows a question's program as written and its code options as code, on a phone", async () => {
    await atViewport({ height: 844, width: 390 }, async () => {
      const lesson = buildLesson([
        contentStep("check", {
          content: {
            basis: null,
            options: [
              {
                id: "a",
                isCorrect: true,
                reason: "The `if` skips 0.",
                text: fence("python", ["print(1)", "print(2)"]),
              },
              {
                id: "b",
                isCorrect: false,
                reason: "`range(3)` starts at 0.",
                text: fence("python", ["print(0)", "print(1)"]),
              },
            ],
            question: `What does this print first?\n${fence("python", PROGRAM)}`,
          },
        }),
      ]);

      renderLessonPlayer({ lesson });

      await expect
        .element(page.getByRole("heading", { name: "What does this print first?" }))
        .toBeVisible();

      const program = page.getByRole("group", { name: "Code" });

      await expect.element(program).toBeVisible();
      expect(codeLines(program.element())).toStrictEqual(PROGRAM);
      expect(document.querySelector("h2 [data-slot='code-lines']")).toBeNull();
      expect(noSidewaysScroll()).toBe(true);

      const right = page.getByRole("radio", { name: "Line 1: print(1) Line 2: print(2)" });

      await expect.element(right).toBeVisible();
      expect(right.element().querySelector("[data-slot='code-snippet']")).not.toBeNull();

      await right.click();
      await page.getByRole("button", { name: /^Check/u }).click();
      await page.getByRole("button", { name: /^Continue/u }).click();

      await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
    });
  });

  it("names code by its lines and how far each is indented, and inline code as written", async () => {
    const lesson = buildLesson([
      contentStep("check", {
        content: {
          basis: null,
          options: [
            {
              id: "inside",
              isCorrect: true,
              reason: "The `print` is inside the loop.",
              text: fence("python", ["for fruta in frutas:", "    print(fruta)"]),
            },
            {
              id: "outside",
              isCorrect: false,
              reason: "This `print` runs once, after the loop.",
              text: fence("python", ["for fruta in frutas:", "print(fruta)"]),
            },
            {
              id: "list",
              isCorrect: false,
              reason: "This builds a list.",
              text: "`resultado=list(range(1,6))`",
            },
          ],
          question: `Which one prints every fruit?\n${fence("python", ["frutas = ['maçã']", "", "\tprint(frutas)"])}`,
        },
      }),
    ]);

    renderLessonPlayer({ lesson });

    await expect.element(page.getByRole("radio").first()).toBeVisible();

    const names = await chromeNames("radio");

    expect(names.toSorted()).toStrictEqual([
      "Line 1: for fruta in frutas: Line 2, indented 4 spaces: print(fruta)",
      "Line 1: for fruta in frutas: Line 2: print(fruta)",
      "resultado=list(range(1,6))",
    ]);

    const text = await chromeNames("StaticText");

    expect(text).toStrictEqual(
      expect.arrayContaining([
        "Line 1: frutas = ['maçã']",
        "Line 2: blank",
        "Line 3, indented 1 tab: print(frutas)",
      ]),
    );

    expect(text).not.toContain("frutas = ['maçã']");
  });
});
