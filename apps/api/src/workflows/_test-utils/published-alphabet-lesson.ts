import { randomUUID } from "node:crypto";
import {
  type AlphabetLessonContent,
  generateAlphabetLesson,
} from "@zoonk/ai/tasks/language/alphabet-lesson";
import {
  publishAlphabetLesson,
  writeAlphabetLesson,
} from "@zoonk/core/library/language/alphabet/write-alphabet-lesson";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { vi } from "vitest";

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

export async function publishCyrillic() {
  const user = await userFixture();
  const workflowRunId = randomUUID();

  vi.mocked(generateAlphabetLesson).mockResolvedValueOnce(
    taskResult(CYRILLIC, { model: "openai/gpt-6-luna" }),
  );

  const written = await writeAlphabetLesson({
    learnerLanguage: `x${randomUUID().slice(0, CODE_LENGTH)}`,
    targetLanguage: "ru",
    workflowRunId,
  });

  if (written.status !== "written") {
    throw new Error(`The alphabet lesson wasn't written: ${written.status}`);
  }

  await publishAlphabetLesson({
    ...written,
    audioUrls: Object.fromEntries(written.clips.map((text) => [text, `https://blob.test/${text}`])),
    userId: user.id,
    workflowRunId,
  });

  return { lessonId: written.lessonId, userId: user.id };
}
