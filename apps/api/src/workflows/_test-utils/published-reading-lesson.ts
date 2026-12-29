import { randomUUID } from "node:crypto";
import { type AlphabetLessonContent } from "@zoonk/ai/tasks/language/alphabet-lesson";
import { claimLibraryGeneration } from "@zoonk/core/library/claims/generation-claim";
import { getReadingLessonKey } from "@zoonk/core/library/language/reading/reading-lesson-identity";
import { saveReadingLesson } from "@zoonk/core/library/language/reading/write-reading-lesson";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { taskResult } from "@zoonk/testing/task-result";

const CODE_LENGTH = 8;

export const CYRILLIC: AlphabetLessonContent = {
  canDo: "Leia e pronuncie в, х, о e к.",
  description: "Suas primeiras letras russas.",
  intro: [{ text: "Leia da esquerda para a direita.", title: "Direção" }],
  letters: [
    ["в", "v", "ва", "Como o v de “vida”; ouça ва (va)."],
    ["х", "kh", "ха", "Mais atrás que o h de “hora”; ouça ха (kha)."],
    ["о", "o", "о", "Como o ô de “avô”."],
    ["к", "k", "ка", "Como o c de “casa”; ouça ка (ka)."],
  ].map(([symbol = "", readingAid = "", audioText = "", pronunciation = ""]) => ({
    audioText,
    forms: [],
    ipa: "/x/",
    pronunciation,
    readingAid,
    symbol,
  })),
  script: "Cirílico",
  summary: ["Leia uma letra por vez."],
  title: "Primeiras letras russas",
};

const LETTERS = "ghijklmnop";

/** A reader language nobody else's lesson has, which a locale still parses. */
function freshReader(): string {
  return randomUUID()
    .replaceAll(/\d/gu, (digit) => LETTERS[Number(digit)] ?? "")
    .replaceAll("-", "")
    .slice(0, CODE_LENGTH);
}

const { letters } = CYRILLIC;

/**
 * The course's first reading lesson, written and waiting to be published by the run that holds it.
 */
export async function writtenCyrillic() {
  const workflowRunId = randomUUID();

  const lesson = await libraryLessonFixture({
    identityKey: getReadingLessonKey({ number: 1, targetLanguage: "ru" }),
    language: freshReader(),
    targetLanguage: "ru",
  });

  await claimLibraryGeneration({ id: lesson.id, target: "lessonContent", workflowRunId });

  return {
    lessonId: lesson.id,
    workflowRunId,
    written: {
      clips: letters.map(({ audioText }) => audioText),
      lesson: CYRILLIC,
      provenance: taskResult(CYRILLIC, { model: "openai/gpt-6-luna" }).provenance,
      reading: [],
      targetLanguage: "ru",
      words: [],
    },
  };
}

export async function publishCyrillic() {
  const { lessonId, workflowRunId, written } = await writtenCyrillic();

  await saveReadingLesson({
    ...written,
    audioUrls: Object.fromEntries(written.clips.map((text) => [text, `https://blob.test/${text}`])),
    lessonId,
    workflowRunId,
  });

  return { lessonId };
}
