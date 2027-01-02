import { type LessonGuideline, type LessonLaw } from "@zoonk/ai/tasks/lesson-laws/lesson-laws";
import { type FoundLessonSource } from "@zoonk/core/library/lessons/lesson-laws";
import { pickSourceArticles } from "@zoonk/core/library/sources/pick-source-articles";
import { type SourceToLookUp } from "@zoonk/core/library/sources/source-lookup-identity";
import { lookUpSource } from "./look-up-source";

export type NamedSource = { lookup: SourceToLookUp; searchTerms: string[] };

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
    searchTerms: law.searchTerms,
  };
}

function fromGuideline(guideline: LessonGuideline): NamedSource {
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
    searchTerms: guideline.passageTerms,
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

async function pickSourceArticlesStep(input: Parameters<typeof pickSourceArticles>[0]) {
  "use step";
  return pickSourceArticles(input);
}

type PickContext = Pick<Parameters<typeof pickSourceArticles>[0], "analytics" | "reader">;

/** Null when its text can't be found or read. */
async function findNamedSource({
  named: { lookup, searchTerms },
  ...context
}: PickContext & { named: NamedSource }): Promise<FoundLessonSource | null> {
  const sourceId = await lookUpSource({ isPrivate: context.reader.isPrivate, source: lookup });

  if (!sourceId) {
    return null;
  }

  if (lookup.kind === "guideline") {
    return { articles: [], searchTerms, sourceId };
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- With no articles picked, they're ranked by the law's and the reader's words.
  const [picked] = await Promise.allSettled([
    pickSourceArticlesStep({ ...context, law: lookup.name, sourceId }),
  ]);

  return { articles: picked.status === "fulfilled" ? picked.value : [], searchTerms, sourceId };
}

/** `unread` are the documents whose text can't be found or read. */
export async function lookUpNamedSources({
  named,
  ...context
}: PickContext & { named: readonly NamedSource[] }): Promise<{
  found: FoundLessonSource[];
  unread: NamedSource[];
}> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- A document whose text can't be found or read leaves the content to go on without it.
  const lookups = await Promise.allSettled(
    named.map((source) => findNamedSource({ ...context, named: source })),
  );

  const found = lookups.map((lookup) => (lookup.status === "fulfilled" ? lookup.value : null));

  return {
    found: found.filter((source) => source !== null),
    unread: named.filter((_, index) => !found[index]),
  };
}
