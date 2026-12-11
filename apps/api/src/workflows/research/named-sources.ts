import { type LessonGuideline, type LessonLaw } from "@zoonk/ai/tasks/lesson-laws/lesson-laws";
import { type FoundLessonSource } from "@zoonk/core/library/lessons/lesson-laws";
import { type SourceToLookUp } from "@zoonk/core/library/sources/source-lookup-identity";
import { lookUpSource } from "./look-up-source";

/** What a lookup needs, and the hints and terms in the document's language that pick its passages. */
type NamedSource = { lookup: SourceToLookUp; picks: Omit<FoundLessonSource, "sourceId"> };

function fromLaw(law: LessonLaw): NamedSource {
  return {
    lookup: {
      issuer: law.country,
      kind: "law",
      language: law.language,
      name: law.name,
      officialDomains: law.officialDomains,
      queries: law.queries,
      searchTerms: law.searchTerms,
    },
    picks: { articles: law.articles, kind: "law", searchTerms: law.searchTerms },
  };
}

export function fromGuideline(guideline: LessonGuideline): NamedSource {
  return {
    lookup: {
      issuer: guideline.publisher,
      kind: "guideline",
      language: guideline.language,
      name: guideline.name,
      officialDomains: guideline.officialDomains,
      queries: guideline.queries,
      searchTerms: guideline.searchTerms,
    },
    picks: { articles: [], kind: "guideline", searchTerms: guideline.passageTerms },
  };
}

export function toNamedSources({
  guidelines,
  laws,
}: {
  guidelines: readonly LessonGuideline[];
  laws: readonly LessonLaw[];
}): NamedSource[] {
  return [
    ...laws.map((law) => fromLaw(law)),
    ...guidelines.map((guideline) => fromGuideline(guideline)),
  ];
}

/** Each named document that was found, in the order named; one that wasn't is left out. */
export async function lookUpNamedSources(
  named: readonly NamedSource[],
): Promise<FoundLessonSource[]> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- A document whose text can't be found or read leaves the content to go on without it.
  const lookups = await Promise.allSettled(named.map(({ lookup }) => lookUpSource(lookup)));

  return named.flatMap(({ picks }, index) => {
    const lookup = lookups[index];
    const sourceId = lookup?.status === "fulfilled" ? lookup.value : null;

    return sourceId ? [{ ...picks, sourceId }] : [];
  });
}
