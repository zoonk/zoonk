"use client";

import { lessonWordsSchema } from "@zoonk/core/brands/lessons/lesson-words-contract";
import { safeAsync } from "@zoonk/utils/error";
import { z } from "zod";
import { getBrowserApiUrl } from "../lib/browser-api-url";

/** `code` finds it too, after every lesson that says the same in words. */
export type SaidInLesson = {
  code: readonly string[];
  lines: readonly string[];
  words: readonly string[];
};

export type LessonWords = ReadonlyMap<string, SaidInLesson>;

const answerSchema = z.object({ lessons: z.array(lessonWordsSchema) });

/** What each lesson of a company's page says, by its id. Null when it couldn't be read. */
export async function readLessonWords({
  brandSlug,
  language,
}: {
  brandSlug: string;
  language: string;
}): Promise<LessonWords | null> {
  const { data } = await safeAsync<unknown>(async () => {
    const response = await fetch(
      `${getBrowserApiUrl()}/v1/brands/${encodeURIComponent(brandSlug)}/company-lesson-words?language=${language}`,
    );

    return response.ok ? response.json() : null;
  });

  const answer = answerSchema.safeParse(data).data;

  return answer
    ? new Map(
        answer.lessons.map(({ code, id, lines, words }) => [
          id,
          { code: code.split(" "), lines, words: words.split(" ") },
        ]),
      )
    : null;
}
