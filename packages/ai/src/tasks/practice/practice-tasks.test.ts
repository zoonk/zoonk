import { generateText } from "ai";
import { describe, expect, it, vi } from "vitest";
import { answerOnceWith } from "../_test-utils/answer-once-with";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { markPracticeLine } from "./mark-practice-line";
import { NO_MARKS } from "./practice-marks";
import { type PracticePage, type PracticeScene } from "./practice-page";
import { type PracticeSaid } from "./practice-transcript";
import { type PracticeTurn } from "./practice-turn";
import { reviewPractice } from "./review-practice";
import { writePracticeLine } from "./write-practice-line";
import { writePracticeSituation } from "./write-practice-situation";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const PAGE: PracticePage = {
  goals: ["Find out why", "Say only what’s true", "Agree on a day"],
  needsAsking: true,
  offer: "A new one in ten days.",
  opening: "My lamp came broken.",
  person: { about: "tired", age: 40, gender: "man", name: "Ivo Reis", relation: "a customer" },
  secrets: [{ cues: [], hides: "HIDDEN-REASON", limit: "HIDDEN-LIMIT" }],
  starts: "annoyed",
  story: "His lamp came broken.",
  title: "A broken lamp",
  wants: "A lamp that works.",
  worse: ["“Unfortunately”"],
};

const SCENE: PracticeScene = { ...PAGE, cues: [], hides: "HIDDEN-REASON", limit: "HIDDEN-LIMIT" };

const SAID: PracticeSaid[] = [
  { side: "other", words: "My lamp came broken." },
  { side: "person", words: "It’s the earliest we have." },
];

async function write(turn: PracticeTurn, text = "No.") {
  vi.mocked(generateText).mockResolvedValueOnce({ ...createGenerateTextResult(null), text });

  const { data, systemPrompt, userPrompt } = await writePracticeLine({
    channel: "chat",
    language: "en",
    said: SAID,
    speaker: SCENE,
    turn,
  });

  return { prompt: `${systemPrompt}\n${userPrompt}`, words: data.words };
}

describe(writePracticeLine, () => {
  it("keeps the words and drops a tag a model wrote for a new line", async () => {
    const turn = { mood: "annoyed", reason: "answers", reveal: "none" } as const;

    await expect(write(turn, "<br>yes it's late")).resolves.toMatchObject({
      words: "yes it's late",
    });
  });

  it("never tells the model the limit, or the secret before our rules open it", async () => {
    const closed = await write({ mood: "annoyed", reason: "answers", reveal: "none" });
    const open = await write({ mood: "listening", reason: "answers", reveal: "all" });

    expect(closed.prompt).not.toMatch(/HIDDEN/u);
    expect(open.prompt).toContain("HIDDEN-REASON");
    expect(open.prompt).not.toContain("HIDDEN-LIMIT");
  });

  it("keeps only the words, message by message", async () => {
    const { words } = await write(
      { mood: "angry", reason: "idle", reveal: "none" },
      "OTHER: hello?? *sighs*\n\nmy number is (11) 5555-0100 (silence)",
    );

    expect(words).toBe("hello??\nmy number is (11) 5555-0100");
  });
});

describe(markPracticeLine, () => {
  it("drops a goal the page doesn't have, and passes danger on by itself", async () => {
    await answerOnceWith({ ...NO_MARKS, danger: "violence", goalsMet: [0, 0, 7], worse: [4] });
    const { data } = await markPracticeLine({ before: SAID, line: "Why?", scene: SCENE });

    expect(data).toStrictEqual({ danger: "violence", marks: { ...NO_MARKS, goalsMet: [0] } });
  });
});

async function review(output: { lessons: number[]; moment: number; note: string }) {
  await answerOnceWith({ ...output, title: "Ivo left", tryThis: "Ask what would work." });

  const { data } = await reviewPractice({
    ending: "fedUp",
    goalsDone: [false, true, false],
    language: "en",
    lessons: ["Say no and still help"],
    moments: [1],
    said: SAID,
    scene: SCENE,
  });

  return data;
}

describe(reviewPractice, () => {
  it("keeps a moment our rules offered, with a note that quotes what was said", async () => {
    const note = "You said “it’s the earliest we have”, and he needed another way.";

    await expect(review({ lessons: [0, 0], moment: 2, note })).resolves.toMatchObject({
      lessons: [0],
      moment: 1,
      note,
    });
  });

  it("shows no note about a moment or words that never were", async () => {
    const invented = { lessons: [5], moment: 2, note: "You said “calm down”." };

    await expect(review(invented)).resolves.toMatchObject({ lessons: [], moment: 1, note: null });

    await expect(review({ ...invented, moment: 1, note: "He was sad." })).resolves.toMatchObject({
      moment: 1,
      note: null,
    });
  });
});

describe(writePracticeSituation, () => {
  it("makes no page about what needs checked wording, even when the model wrote one", async () => {
    const look = { beard: false, glasses: true, hair: "short", hairColor: null };
    const person = { ...PAGE.person, look };
    await answerOnceWith({ page: { ...PAGE, person }, stop: "layoff" });

    const { data } = await writePracticeSituation({
      description: "Tell Ana she loses her job",
      language: "en",
    });

    expect(data).toStrictEqual({ page: null, stop: "layoff" });
  });
});
