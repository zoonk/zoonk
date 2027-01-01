import { describe, expect, it } from "vitest";
import { type PlayableLibraryStep } from "../playable-lesson";
import { gradeLessonAnswer } from "./grade-lesson-answer";

function spokenStep(targetText: string): PlayableLibraryStep {
  return {
    content: { language: "sr", prompt: "Say it.", targetText },
    id: "step",
    kind: "spokenAnswer",
  } as unknown as PlayableLibraryStep;
}

async function gradeTyped({ targetText, text }: { targetText: string; text: string }) {
  return gradeLessonAnswer({
    answer: { kind: "spokenAnswer", text } as never,
    lesson: { language: "en", targetLanguage: "sr" },
    step: spokenStep(targetText),
    useModel: false,
    userId: "user",
  });
}

describe("typing a Serbian sentence instead of saying it", () => {
  it("accepts it typed in Latin letters", async () => {
    const verdict = await gradeTyped({ targetText: "Добар дан!", text: "dobar dan" });

    expect(verdict?.isCorrect).toBe(true);
  });

  it("accepts it typed in Cyrillic and still flags a wrong word", async () => {
    const cyrillic = await gradeTyped({ targetText: "Добар дан!", text: "добар дан" });
    const wrong = await gradeTyped({ targetText: "Добар дан!", text: "dobro jutro" });

    expect(cyrillic?.isCorrect).toBe(true);
    expect(wrong?.isCorrect).toBe(false);
  });
});

const LINE = "Soy Ana. ¿Cómo estás?";
const TILES = ["Soy", "Ana", "Cómo", "estás", "gracias", "Bien"];

/** A line a school's student built, with nobody to judge it. */
async function gradeBuilt({
  kind,
  line = LINE,
  tiles = TILES,
  words,
}: {
  kind: "listening" | "reading" | "reply";
  line?: string;
  tiles?: readonly string[];
  words: readonly string[];
}) {
  const step = {
    exercise: {
      content: {},
      id: "line",
      kind,
      position: 0,
      sentence: {
        explanation: "Give your name, then ask.",
        id: "sentence",
        otherSentenceOrders: [],
        otherTranslationOrders: [],
        sentence: line,
        translation: line,
      },
      word: null,
      wordBankOptions: tiles.map((word) => ({ word })),
    },
    id: "line",
    kind,
  } as unknown as PlayableLibraryStep;

  const verdict = await gradeLessonAnswer({
    answer: { arrangedWords: [...words], kind },
    lesson: { language: "en", targetLanguage: "es" },
    listDecides: true,
    step,
    useModel: false,
  });

  return verdict && { checked: verdict.checked, isCorrect: verdict.isCorrect };
}

/** "Gracias", where another line was asked for. */
async function gradeWritten(sampleAnswer: string) {
  const verdict = await gradeLessonAnswer({
    answer: { kind: "typedAnswer", text: "Gracias" },
    lesson: { language: "en", targetLanguage: "es" },
    listDecides: true,
    step: {
      content: { acceptedAnswers: [sampleAnswer], keyPoints: [], question: "", sampleAnswer },
      id: "step",
      kind: "typedAnswer",
    } as unknown as PlayableLibraryStep,
    useModel: false,
  });

  return verdict && { checked: verdict.checked, isCorrect: verdict.isCorrect };
}

const RIGHT = { checked: true, isCorrect: true };
const WRONG = { checked: true, isCorrect: false };

describe("a line built at a school, where nobody judges what the list doesn't have", () => {
  it("is wrong with other words or a broken order, so the student tries again", async () => {
    for (const kind of ["listening", "reading", "reply"] as const) {
      // oxlint-disable-next-line no-await-in-loop -- One kind of screen after another.
      await expect(gradeBuilt({ kind, words: ["gracias"] })).resolves.toStrictEqual(WRONG);

      // oxlint-disable-next-line no-await-in-loop -- See above.
      await expect(
        gradeBuilt({ kind, words: ["Ana", "Soy", "estás", "Cómo"] }),
      ).resolves.toStrictEqual(WRONG);
    }
  });

  it("is right as a reply that says the same sentences in another order", async () => {
    const words = ["Cómo", "estás", "Soy", "Ana"];

    await expect(gradeBuilt({ kind: "reply", words })).resolves.toStrictEqual(RIGHT);
    await expect(gradeBuilt({ kind: "reading", words })).resolves.toStrictEqual(WRONG);

    await expect(gradeBuilt({ kind: "reply", words: ["Cómo", "estás"] })).resolves.toStrictEqual(
      WRONG,
    );
  });

  it("is right when two of its sentences begin alike", async () => {
    const asked = { kind: "reply", line: "No. No quiero.", tiles: ["No", "No", "quiero"] } as const;

    await expect(gradeBuilt({ ...asked, words: ["No", "quiero", "No"] })).resolves.toStrictEqual(
      RIGHT,
    );

    await expect(gradeBuilt({ ...asked, words: ["quiero", "No", "No"] })).resolves.toStrictEqual(
      WRONG,
    );
  });

  it("is wrong when they write another short line, and a longer text is left for a teacher", async () => {
    await expect(gradeWritten("Sí, por favor")).resolves.toStrictEqual(WRONG);

    await expect(
      gradeWritten("Hola, soy Ana y vivo en Puebla con mi mamá y mi hermano"),
    ).resolves.toStrictEqual({ checked: false, isCorrect: false });
  });
});
