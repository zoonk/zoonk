import { type ReminderMessage } from "@zoonk/core/reminders/reminder-message";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { type ReminderWords, loadReminderWords, writeReminderText } from "./reminder-copy";

type Values = Record<string, number | string>;
type Extracted = string | { message: string; values?: Values };

// The extractor turns `t("…")` into catalog lookups only in a Next build; tests format the English.
vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");

  return {
    getExtracted: async () => (input: Extracted, values?: Values) => {
      const { message, values: inline } = typeof input === "string" ? { message: input } : input;
      return createTranslator({ locale: "en", messages: { message } })("message", inline ?? values);
    },
  };
});

const DEBT = /\b(?:behind|missed|catch up|overdue|to go|left today|minutes left|other goals?)\b/iu;

function reminder(overrides: Partial<ReminderMessage> = {}): ReminderMessage {
  return {
    bodyVariant: 0,
    daysToExam: null,
    goalId: "goal",
    goalTitle: "Italian",
    next: { kind: "lesson", minutes: 6, title: "Ordering coffee" },
    otherGoals: 0,
    situation: "next",
    titleVariant: 0,
    ...overrides,
  };
}

describe(writeReminderText, () => {
  let words: ReminderWords;

  beforeAll(async () => {
    words = await loadReminderWords("en");
  });

  it("names the next lesson in the title and the goal with the lesson's minutes in the body", () => {
    expect(writeReminderText({ message: reminder(), words })).toStrictEqual({
      body: "About 6 minutes in your Italian plan.",
      title: "Next up: Ordering coffee",
    });
  });

  it("names a stop without a title by its kind", () => {
    const next = { kind: "trickster", minutes: 4, title: null } as const;

    expect(writeReminderText({ message: reminder({ next }), words }).title).toBe(
      "Next up: The Trickster",
    );
  });

  it("invites a started stop back without counting its minutes", () => {
    const text = writeReminderText({ message: reminder({ situation: "continue" }), words });

    expect(text).toStrictEqual({
      body: "It picks up where you left off in your Italian plan.",
      title: "Pick up where you left off: Ordering coffee",
    });
  });

  it("says how far away the exam is in its last days", () => {
    const exam = reminder({ daysToExam: 12, goalTitle: "ENEM", situation: "exam" });

    expect(writeReminderText({ message: exam, words }).body).toBe(
      "ENEM is in 12 days. This step takes about 6 minutes.",
    );
  });

  it("words one goal the same whatever other goals the learner has", () => {
    expect(writeReminderText({ message: reminder({ otherGoals: 3 }), words })).toStrictEqual(
      writeReminderText({ message: reminder(), words }),
    );
  });

  it("never reports a debt in any variant", () => {
    const texts = (["next", "continue", "exam"] as const).flatMap((situation) =>
      Array.from({ length: 7 }, (_, titleVariant) =>
        Array.from({ length: 3 }, (_unused, bodyVariant) =>
          writeReminderText({
            message: reminder({ bodyVariant, daysToExam: 3, situation, titleVariant }),
            words,
          }),
        ),
      ).flat(),
    );

    expect(texts.filter(({ body, title }) => DEBT.test(`${title} ${body}`))).toStrictEqual([]);
  });
});
