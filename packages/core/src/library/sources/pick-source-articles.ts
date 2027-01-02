import "server-only";
import { pickLawArticles } from "@zoonk/ai/tasks/lesson-laws/pick-law-articles";
import { type CurriculumAnalytics } from "../curriculum/curriculum-scope";
import { findCurrentSources } from "../lessons/lesson-laws";
import { buildLawIndex } from "./law-index";

/** What a lesson or a set of questions is about, which decides the articles it reads. */
export type LawReader = {
  chapter: string;
  description: string;
  isPrivate: boolean;
  skills: string[];
};

/**
 * Internal workflow bridge: the labels of the law's articles to read, the most central first. Empty
 * for a text not written in articles.
 */
export async function pickSourceArticles({
  analytics,
  law,
  reader,
  sourceId,
}: {
  analytics?: CurriculumAnalytics;
  law: string;
  reader: LawReader;
  sourceId: string;
}): Promise<string[]> {
  const sources = await findCurrentSources([sourceId]);
  const index = buildLawIndex(sources.get(sourceId)?.extractedText ?? "");

  if (!index) {
    return [];
  }

  const { data } = await pickLawArticles({ ...reader, analytics, index: index.text, law });
  return [...new Set(data.articles.flatMap((line) => index.labels[line - 1] ?? []))];
}
