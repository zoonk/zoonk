import { randomUUID } from "node:crypto";
import { type SourceToLookUp } from "@zoonk/core/library/sources/source-lookup-identity";
import { recordSourceLookup } from "@zoonk/core/library/sources/source-lookups";
import { db, eq, tables } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { MS_PER_DAY } from "@zoonk/utils/date";

const WORD_LENGTH = 10;
const DAYS_SINCE_CHECK = 31;

export function guidelineToLookUp(attrs: Partial<SourceToLookUp> = {}): SourceToLookUp {
  const word = `zq${randomUUID().replaceAll("-", "").slice(0, WORD_LENGTH)}`;

  return {
    issuer: "ASRM",
    kind: "guideline",
    language: "en",
    name: `Recurrent pregnancy loss ${word}`,
    officialDomains: ["asrm.org"],
    queries: [`asrm recurrent pregnancy loss ${word}`],
    searchTerms: [word],
    ...attrs,
  };
}

/** A lesson that reads the guideline's stored edition, checked over 30 days ago. */
export async function sharedLessonGuideline(guideline: SourceToLookUp) {
  const [old, lesson] = await Promise.all([
    sourceFixture({
      extractedText:
        "Recurrent pregnancy loss: a committee opinion (2012). Two clinical pregnancies.",
      language: "en",
      readVersion: 1,
      structure: { images: 0, pages: null, topic: "guideline" },
      title: "Evaluation and treatment of recurrent pregnancy loss (2012)",
      url: `https://www.asrm.org/${randomUUID()}`,
    }),
    libraryLessonFixture(),
  ]);

  await recordSourceLookup({ source: guideline, sourceId: old.id });

  await Promise.all([
    db
      .update(tables.sourceLookups)
      .set({ checkedAt: new Date(Date.now() - DAYS_SINCE_CHECK * MS_PER_DAY) })
      .where(eq(tables.sourceLookups.sourceId, old.id)),
    db
      .insert(tables.lessonSources)
      .values({ articles: [], lessonId: lesson.id, searchTerms: [], sourceId: old.id }),
  ]);

  return { lesson, old };
}
