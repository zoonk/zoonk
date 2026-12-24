import { assert, describe, expect, it, onTestFinished, vi } from "vitest";
import { page } from "vitest/browser";
import { moveWithKeyboard } from "../_test-utils/keyboard";
import { atLargeTextOnSmallPhone } from "../_test-utils/large-text";
import {
  type Actions,
  openPractice,
  practiceEntries,
  practiceFeedback,
  bankQuestion as question,
} from "../_test-utils/mistake-practice";
import { teachingStep } from "../preview/preview-steps";

function bankFeedback() {
  return { ...practiceFeedback(), lessonResult: null };
}

function verdict() {
  return page.getByRole("region", { name: "Answer feedback" });
}

/** Explain holds what the bar's verdict leaves out; outside a tutor's aside it opens as a sheet. */
async function openExplain() {
  await verdict().getByRole("button", { name: "Explain" }).click();
  return page.getByRole("dialog", { name: "Explain" });
}

/** Stops the verdict's bar partway up, until a press starts. */
function holdRise({ propertyName, target }: TransitionEvent) {
  if (propertyName !== "grid-template-rows" || !(target instanceof HTMLElement)) {
    return;
  }

  const [rise] = target.getAnimations();
  assert(rise);
  rise.pause();
  rise.currentTime = 80;
  document.addEventListener("pointerdown", () => rise.finish(), { once: true });
}

describe("exact standalone bank mistake practice", () => {
  it("opens the question while the recap saves and keeps those ideas in Explain on a later question", async () => {
    const saving = Promise.withResolvers<boolean>();
    const acknowledgeIdeas = vi.fn<Actions["acknowledgeIdeas"]>().mockReturnValue(saving.promise);
    const lesson = { id: "lesson", ideas: ["Divide the whole by five."], title: "Percentages" };
    const [first] = practiceEntries(null, question("numeric"), { kind: "reteach", lesson });

    openPractice(
      null,
      { acknowledgeIdeas, answer: async () => bankFeedback() },
      undefined,
      undefined,
      { practice: [first!, { ...first!, ideasFirst: false, mistakeId: "second" }] },
    );

    await page.getByRole("button", { exact: true, name: "Start" }).click();

    await expect.element(page.getByRole("textbox")).toBeVisible();

    saving.resolve(true);
    await page.getByRole("textbox").fill("8");
    await page.getByRole("button", { name: /^Check/u }).click();
    await page.getByRole("button", { name: /^Continue/u }).click();
    await page.getByRole("textbox").fill("8");
    await page.getByRole("button", { name: /^Check/u }).click();
    const explain = await openExplain();

    await expect.element(explain.getByText("Divide the whole by five.")).toBeVisible();
    expect(acknowledgeIdeas).toHaveBeenCalledOnce();
  });

  it("keeps the original numeric values and draft after a lost response", async () => {
    const answer = vi
      .fn<Actions["answer"]>()
      .mockRejectedValueOnce(new Error("Lost response"))
      .mockResolvedValue({
        ...bankFeedback(),
        correctAnswer: { number: 8 },
        workedSteps: ["40 × 0.2 = 8"],
      });

    openPractice(null, { answer }, question("numeric"));

    await expect.element(page.getByRole("heading", { name: "What is 20% of 40?" })).toBeVisible();
    await expect.element(page.getByRole("textbox")).toHaveFocus();

    await page.getByRole("textbox").fill("8");
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByRole("alert")).toBeVisible();
    await expect.element(page.getByRole("textbox")).toHaveValue("8");

    await page.getByRole("button", { name: "Try again" }).click();

    await expect.element(page.getByRole("region", { name: "Answer feedback" })).toBeVisible();
    expect(answer.mock.calls[0]?.[0]).toStrictEqual(answer.mock.calls[1]?.[0]);

    expect(answer.mock.calls[1]?.[0]).toMatchObject({
      answer: { number: 8 },
      itemId: "original-bank-item",
    });

    const explain = await openExplain();

    await expect.element(explain.getByText("40 × 0.2 = 8")).toBeVisible();
  });

  it("opens Explain from a press that starts while the verdict is still rising", async () => {
    const feedback = { ...bankFeedback(), workedSteps: ["40 × 0.2 = 8"] };
    openPractice(null, { answer: async () => feedback }, question("numeric"));

    document.addEventListener("transitionrun", holdRise);
    onTestFinished(() => document.removeEventListener("transitionrun", holdRise));

    await page.getByRole("textbox").fill("8");
    await page.getByRole("button", { name: /^Check/u }).click();

    await verdict()
      .getByRole("button", { name: "Explain" })
      .click({ delay: 50, position: { x: 40, y: 32 } });

    await expect.element(page.getByRole("dialog", { name: "Explain" })).toBeVisible();
  });

  it("reads a Portuguese grouped number and shows the correction in the question's language", async () => {
    const answer = vi
      .fn<Actions["answer"]>()
      .mockResolvedValue({
        ...practiceFeedback(false),
        answerId: "saved-answer",
        correctAnswer: { number: 1234.5 },
        formattedAnswer: "1.234,5 m",
        lessonResult: null,
      });

    const numeric = question("numeric");
    assert(numeric.format === "numeric");

    openPractice(
      null,
      { answer },
      {
        ...numeric,
        entry: { kind: "number", locale: "pt", places: null },
        question: "Qual é a distância?",
        unit: { position: "suffix", symbol: "m" },
      },
    );

    await page.getByRole("textbox").fill("1.234");
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(verdict().getByText("Right answer: 1.234,5 m")).toBeVisible();
    expect(answer.mock.calls[0]?.[0]).toMatchObject({ answer: { number: 1234 } });
  });

  it("checks a typed bank answer and shows its correct original wording as typed", async () => {
    const answer = vi
      .fn<Actions["answer"]>()
      .mockResolvedValue({
        ...bankFeedback(),
        correctAnswer: { text: "__init__(self, **kwargs**)" },
        fixed: false,
        fixedMistakeIds: [],
        isCorrect: false,
        mistakeStatus: "open",
      });

    openPractice(null, { answer }, question("typed"));

    await expect.element(page.getByRole("textbox")).toHaveFocus();

    await page.getByRole("textbox").fill("Chloroplast");
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByText("Right answer: __init__(self, **kwargs**)")).toBeVisible();

    expect(answer).toHaveBeenCalledWith(
      expect.objectContaining({
        answer: { text: "Chloroplast" },
        itemId: "original-bank-item",
        showing: "mistake:original-mistake:1",
      }),
    );
  });

  it("shows the right order and where each step started, even when two read alike", async () => {
    const answer = vi
      .fn<Actions["answer"]>()
      .mockResolvedValue({
        ...practiceFeedback(false),
        correctAnswer: { order: [2, 0, 1] },
        lessonResult: null,
      });

    openPractice(null, { answer }, question("order"));
    await moveWithKeyboard({ from: 2, item: "Plant", to: 1 });

    expect(answer).not.toHaveBeenCalled();

    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByRole("region", { name: "Answer feedback" })).toBeVisible();

    const places = page.getByRole("listitem");

    await expect.element(places.first()).toMatchTextContent(/Step 1, you had it 3rd:Wait$/u);
    await expect.element(places.nth(1)).toMatchTextContent(/Step 2, where you had it:Wait$/u);
    await expect.element(places.last()).toMatchTextContent(/Step 3, you had it 1st:Plant$/u);
    await expect.element(page.getByRole("radio")).not.toBeInTheDocument();

    expect(answer).toHaveBeenCalledWith(
      expect.objectContaining({ answer: { order: [1, 0, 2] }, itemId: "original-bank-item" }),
    );
  });

  it("checks each pair as it's made and sends the board by itself on the last pair", async () => {
    const answer = vi
      .fn<Actions["answer"]>()
      .mockResolvedValue({ ...bankFeedback(), correctAnswer: { matches: [0, 1] } });

    openPractice(null, { answer }, question("matchPairs"));
    await page.getByRole("button", { exact: true, name: "Electron" }).click();
    await page.getByRole("button", { exact: true, name: "Negative charge" }).click();
    await page.getByRole("button", { exact: true, name: "Proton" }).click();
    await page.getByRole("button", { exact: true, name: "Positive charge" }).click();

    await expect.element(page.getByRole("region", { name: "Answer feedback" })).toBeVisible();

    expect(answer).toHaveBeenCalledWith(
      expect.objectContaining({
        answer: { matches: [0, 1], misses: [] },
        itemId: "original-bank-item",
      }),
    );
  });

  it("keeps the first card picked after a wrong pair, sends the miss and names it in the result", async () => {
    await atLargeTextOnSmallPhone();

    const answer = vi
      .fn<Actions["answer"]>()
      .mockResolvedValue({
        ...bankFeedback(),
        correctAnswer: { matches: [0, 1] },
        explanation: "Electrons carry the negative charge.",
        isCorrect: false,
      });

    openPractice(null, { answer }, question("matchPairs"));
    const electron = page.getByRole("button", { exact: true, name: "Electron" });
    await page.getByRole("button", { exact: true, name: "Positive charge" }).click();
    await electron.click();

    await expect.element(page.getByRole("button", { name: /^Continue/u })).toBeDisabled();

    await expect
      .element(
        page.getByText(/Electron and Positive charge don’t go together.*Proton → Positive charge/u),
      )
      .toBeInTheDocument();

    await expect
      .element(page.getByText("Proton → Positive charge", { exact: true }))
      .toBeInViewport();

    await expect
      .element(page.getByRole("button", { exact: true, name: "Positive charge" }))
      .toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { exact: true, name: "Proton" }).click();
    await electron.click();
    await page.getByRole("button", { exact: true, name: "Negative charge" }).click();

    await expect.element(verdict().getByText("Electrons carry the negative charge.")).toBeVisible();

    await expect.element(verdict().getByText("Right answer")).not.toBeInTheDocument();

    const explain = await openExplain();

    await expect
      .element(explain.getByText("Electron → Positive charge", { exact: true }))
      .toBeVisible();

    await explain.getByRole("button", { name: "Previous screen" }).click();

    await expect.element(explain).not.toBeInTheDocument();

    await expect
      .element(page.getByRole("button", { name: "Electron, matched with Negative charge" }))
      .toHaveAttribute("data-state", "missed");

    await expect
      .element(page.getByRole("button", { name: "Proton, matched with Positive charge" }))
      .toHaveAttribute("data-state", "right");

    expect(answer).toHaveBeenCalledWith(
      expect.objectContaining({ answer: { matches: [0, 1], misses: [{ left: 0, right: 1 }] } }),
    );
  });

  it("shows each question of a run on a screen of its own, the one before gone", async () => {
    const [numeric] = practiceEntries(null, question("numeric"));
    const [typed] = practiceEntries(null, { ...question("typed"), itemId: "second-bank-item" });
    const [lesson] = practiceEntries(teachingStep("check"));

    openPractice(
      null,
      { answer: vi.fn().mockResolvedValue(bankFeedback()) },
      undefined,
      undefined,
      {
        practice: [
          { ...numeric!, mistakeId: "numeric-mistake" },
          { ...typed!, mistakeId: "typed-mistake" },
          { ...lesson!, mistakeId: "lesson-mistake" },
        ],
      },
    );

    const first = page.getByRole("heading", { name: "What is 20% of 40?" });
    await page.getByRole("textbox").fill("8");
    await page.getByRole("button", { name: /^Check/u }).click();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect
      .element(page.getByRole("heading", { name: "The original bank question" }))
      .toBeVisible();

    await expect.element(first).not.toBeInTheDocument();

    await page.getByRole("textbox").fill("Chloroplast");
    await page.getByRole("button", { name: /^Check/u }).click();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect
      .element(page.getByRole("radio", { name: "Where the electron is most likely to be found" }))
      .toBeVisible();

    await expect
      .element(page.getByRole("heading", { name: "The original bank question" }))
      .not.toBeInTheDocument();

    await expect.element(page.getByRole("textbox")).not.toBeInTheDocument();
  });

  it("opens a second original of the same bank item with an empty answer", async () => {
    const [first] = practiceEntries(null, question("numeric"));

    const [second] = practiceEntries(null, {
      ...question("numeric"),
      question: "What is 10% of 200?",
    });

    openPractice(
      null,
      { answer: vi.fn().mockResolvedValue(bankFeedback()) },
      undefined,
      undefined,
      {
        practice: [
          { ...first!, mistakeId: "first-mistake" },
          { ...second!, mistakeId: "second-mistake" },
        ],
      },
    );

    await page.getByRole("textbox").fill("8");
    await page.getByRole("button", { name: /^Check/u }).click();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: "What is 10% of 200?" })).toBeVisible();
    await expect.element(page.getByRole("textbox")).toHaveValue("");
  });
});
