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
