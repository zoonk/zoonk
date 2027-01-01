import { describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { expectAccessibleScreen } from "../_test-utils/accessibility";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { COMPANY_SCREENS } from "../lesson/company-screens";
import { buildLesson } from "../preview/preview-lesson";
import { PreviewLink } from "../preview/preview-link";
import { activityStep, contentStep, explanationStep, inlineImage } from "../preview/preview-steps";

const image = { alt: "The call, with Help under it", prompt: "The call" };
const shown = { image: inlineImage({ alt: image.alt }) };

const gone = (alt: string) => ({ ...inlineImage({ alt }), url: "data:image/png;base64,AAAA" });

const guessStep = contentStep("hook", {
  content: {
    options: [
      { id: "a", isCorrect: true, text: "The tucked one" },
      { id: "b", isCorrect: false, text: "The loose one" },
    ],
    question: "Which one stays closed?",
    reveal: "The flap has to go inside.",
    variant: "guess",
  },
});

/** As the screen draws it, past the copy a screen reader takes from one that just arrived. */
const onScreen = (words: string) => page.getByRole("main").getByText(words).last();
const placeOf = (words: string) => onScreen(words).element().getBoundingClientRect();

/** It slides in, so its place counts once it stands still. */
async function waitForScreen(words: string) {
  await expect.element(onScreen(words)).toBeVisible();

  await expect
    .poll(
      () =>
        onScreen(words).element().closest('[data-slot="lesson-screen"]')?.getAnimations().length,
    )
    .toBe(0);
}

const listFrames = () => [...document.querySelectorAll("iframe")].map((frame) => frame.src);

describe("a company's lesson on its own product", () => {
  it("goes on when the real button is pressed on the picture, and ends in the product", async () => {
    renderLessonPlayer({
      companyScreens: COMPANY_SCREENS,
      lesson: buildLesson([
        explanationStep(
          {
            frame: { height: 0.5, width: 1, x: 0, y: 0.5 },
            image,
            ring: { height: 0.2, width: 0.2, x: 0.1, y: 0.7 },
            text: "Stuck? **Help** shows a way to say it.",
          },
          shown,
        ),
        explanationStep({
          compare: {
            others: [
              {
                goodFor: "You see what every word means",
                name: "Reading dialogues",
                stopsAt: "Nobody waits for your answer",
              },
            ],
            ours: {
              goodFor: "You answer out loud, any hour",
              name: "A practice call",
              stopsAt: "It's a character, not a friend",
            },
          },
          text: "Two ways to practice.",
        }),
        explanationStep({
          action: { label: "Open Speaking", url: "https://example.com/speaking" },
          text: "Your turn.",
        }),
      ]),
    });

    const said = page.getByRole("status").first();

    await expect.element(said).toBeEmptyDOMElement();

    await expectAccessibleScreen("a screen with a button to press on its picture");

    await page.getByRole("button", { exact: true, name: "Help" }).click();

    // A screen reader hears each new screen once, then nobody reading on meets its words twice.
    await expect.element(said).toHaveTextContent("Two ways to practice.");
    await expect.element(said).toBeEmptyDOMElement();

    await expect.element(page.getByText("It's a character, not a friend")).toBeVisible();

    await expectAccessibleScreen("the ways people do it, compared");

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect
      .element(page.getByRole("link", { name: /^Open Speaking/u }))
      .toHaveAttribute("href", "https://example.com/speaking");
  });

  it("plays the company's own video over the lesson, and asks its host for nothing before", async () => {
    const url = "https://www.youtube-nocookie.com/embed/ZAZWk07AHKc?autoplay=1&rel=0";

    // The frame is drawn, and a test asks nobody's server for anything.
    const noFrames = document.createElement("meta");
    noFrames.httpEquiv = "Content-Security-Policy";
    noFrames.content = "frame-src 'none'";
    document.head.append(noFrames);

    renderLessonPlayer({
      companyScreens: COMPANY_SCREENS,
      lesson: buildLesson([
        explanationStep({ image, text: "You have a call.", video: { url } }, shown),
        explanationStep({ text: "Your turn." }),
      ]),
    });

    await expect.element(page.getByRole("img", { name: image.alt })).toBeVisible();

    expect(listFrames()).toStrictEqual([]);

    await page.getByRole("button", { name: /^Watch/u }).click();

    await expect.poll(listFrames).toStrictEqual([url]);

    await userEvent.keyboard("{Escape}");

    await expect.poll(listFrames).toStrictEqual([]);
    await expect.element(onScreen("You have a call.")).toBeVisible();
  });

  it("says what a picture to choose shows when the picture can't be", async () => {
    const choose = contentStep("hook", {
      content: {
        options: [
          {
            id: "a",
            isCorrect: true,
            picture: { alt: "The flap inside", prompt: "a" },
            text: "In",
          },
          { id: "b", isCorrect: false, picture: { alt: "The flap out", prompt: "b" }, text: "Out" },
        ],
        question: "Which one stays closed?",
        reveal: "The flap has to go inside.",
        variant: "guess",
      },
      optionPictures: { a: gone("The flap inside"), b: gone("The flap out") },
    });

    renderLessonPlayer({ companyScreens: COMPANY_SCREENS, lesson: buildLesson([choose]) });

    await expect.element(page.getByText("The flap inside")).toBeVisible();
    await expect.element(page.getByText("The flap out")).toBeVisible();
  });

  it("says what a part of a picture shows when the picture can't be", async () => {
    renderLessonPlayer({
      companyScreens: COMPANY_SCREENS,
      lesson: buildLesson([
        explanationStep(
          { frame: { height: 0.5, width: 1, x: 0, y: 0.5 }, image, text: "It's still listening." },
          { image: gone(image.alt) },
        ),
      ]),
    });

    await expect.element(page.getByText(image.alt)).toBeVisible();
  });

  it("plays on a company's page as its screens alone, each with one line, and stops at the product", async () => {
    const onProductOpen = vi.fn<() => void>();

    const lesson = buildLesson([
      guessStep,
      explanationStep({
        text: "Most of them forgot.",
        visual: {
          axisStart: null,
          categories: ["Forgot", "Had no money"],
          categoryLabel: "Reason",
          chart: "bar",
          kind: "chart",
          series: [{ name: "Late invoices", values: [61.875, 38.125] }],
          source: "A study of late invoices",
          title: "Why invoices are late",
          unit: "%",
          valueLabel: "Late invoices",
        },
      }),
      explanationStep({
        action: { label: "Open Speaking", url: "https://example.com/speaking" },
        text: "Your turn.",
      }),
    ]);

    renderLessonPlayer({
      companyScreens: COMPANY_SCREENS,
      lesson,
      slots: {
        onProductOpen,
        productNext: <PreviewLink href="/next">Next: another one</PreviewLink>,
      },
    });

    await expect
      .element(page.getByRole("heading", { name: "Which one stays closed?" }))
      .toBeVisible();

    await expect.element(page.getByText("Just a guess, it doesn’t count")).not.toBeInTheDocument();

    await expect
      .element(page.getByRole("button", { name: "Screen options" }))
      .not.toBeInTheDocument();

    await page.getByRole("button", { name: /^See answer/u }).click();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: "Most of them forgot." })).toBeVisible();
    await expect.element(page.getByText("61.875%")).toBeVisible();
    await expect.element(page.getByText("Source: A study of late invoices")).toBeVisible();
    await expect.element(page.getByText("Why invoices are late")).not.toBeInTheDocument();

    await expectAccessibleScreen("bars under the one line that says what they mean");

    await page.getByRole("button", { name: /^Continue/u }).click();

    const open = page.getByRole("link", { name: /^Open Speaking/u });

    await expect.element(open).toBeVisible();
    await expect.element(page.getByRole("link", { name: "Next: another one" })).toBeVisible();

    await userEvent.keyboard("{ArrowRight}");

    await expect.element(open).toBeVisible();
  });

  it("starts every screen at one place at a desk, with its code under its words", async () => {
    const whole = [
      "Say who pays. The price is all it needs.",
      '```ts title="src/remind.ts" {2}\nconst invoice = await marlowick.invoices.get("INV-0042", { include: ["customer", "all"] });\nawait marlowick.reminders.send(invoice.id);\n```',
      "| You see | Do this |\n| --- | --- |\n| `Wrong key` | Copy it again, whole |",
      "Nobody who paid gets one.",
    ].join("\n\n");

    const lesson = buildLesson([
      explanationStep({ text: "Send a note the day it's late." }),
      explanationStep({ text: whole }),
      explanationStep({ text: "Run it.\n\n```text\nSent\n```" }),
    ]);

    renderLessonPlayer({ companyScreens: COMPANY_SCREENS, lesson });

    const goOn = page.getByRole("button", { name: /^Continue/u });

    await goOn.click();

    const pays = "Say who pays. The price is all it needs.";

    await waitForScreen(pays);

    const [long, says, why] = [pays, "You see", "Nobody who paid gets one."].map((words) =>
      placeOf(words),
    );

    expect(long?.bottom).toBeLessThan(says?.top ?? 0);
    expect(says?.bottom).toBeLessThan(why?.top ?? 0);
    expect(why?.left).toBe(long?.left);

    await goOn.click();

    await waitForScreen("Run it.");

    const short = placeOf("Run it.");

    expect([short.left, short.top]).toStrictEqual([long?.left, long?.top]);
  });

  it("sorts cases on the device alone, with nothing of a practice around them, and ends with no product to open", async () => {
    const sort = activityStep({
      content: {
        check: { explanation: "The third late one is a habit.", kind: "interaction" },
        fields: {
          groups: [
            { id: "wait", label: "Wait", rule: "Wait" },
            { id: "call", label: "Call", rule: "Call" },
          ],
          items: [
            { groupId: "wait", id: "a", text: "One day late", why: "Banks rest on Sundays." },
            { groupId: "wait", id: "b", text: "Two days late", why: "They only forgot." },
            { groupId: "call", id: "c", text: "Late three times", why: "A note didn't work." },
            { groupId: "call", id: "d", text: "The bill is wrong", why: "No note settles it." },
          ],
        },
        prompt: "What does each late invoice need?",
        template: "categorize",
      },
    });

    const last = explanationStep({ text: "Run it.\n\n```text\nSent to Rosa\n```" });

    renderLessonPlayer({ companyScreens: COMPANY_SCREENS, lesson: buildLesson([sort, last]) });

    await expect
      .element(page.getByRole("heading", { name: "What does each late invoice need?" }))
      .toBeVisible();

    await expect.element(page.getByText("In practice")).not.toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: /^Start/u })).not.toBeInTheDocument();

    await expectAccessibleScreen("a company's cases to sort");

    const wait = page.getByRole("button", { name: /Wait/u }).first();

    await wait.click();
    await wait.click();
    await wait.click();
    await wait.click();

    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByText("The third late one is a habit.")).toBeVisible();
    await expect.element(page.getByText("Saved")).not.toBeInTheDocument();

    await page.getByRole("button", { name: /^Explain/u }).click();

    await expect.element(page.getByText("A note didn't work.")).toBeVisible();

    await userEvent.keyboard("{Escape}");

    // Until it's gone, the sheet has a Continue of its own.
    await expect.element(page.getByText("A note didn't work.")).not.toBeInTheDocument();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByText("Sent to Rosa")).toBeVisible();

    await page.getByRole("button", { name: /^(?:Continue|Finish)/u }).click();

    await expect.element(page.getByText("Sent to Rosa")).not.toBeInTheDocument();

    // A case someone missed never comes back.
    await expect
      .element(page.getByRole("heading", { name: "What does each late invoice need?" }))
      .not.toBeInTheDocument();
  });
});
