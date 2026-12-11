import "server-only";
import { findCurrentSources } from "../lessons/lesson-laws";
import { type SourceVersion } from "../sources/content-review-flags";
import { pickLawPages, selectLawArticles, toLinkedSourcePages } from "../sources/law-pages";
import { formatMaterialPages } from "../sources/material-pages";

/** What a set's or a skill's questions read of a guideline, labels included: a few sections. */
const ITEM_GUIDELINE_CHARACTERS = 6000;

export type ItemGuideline = {
  /** Read in the query that read the text, so a newer edition flags what was written from this one. */
  source: SourceVersion;
  sources: string;
};

/**
 * Internal workflow bridge: the passages of a guideline's current edition that questions on these
 * skills are written from, picked by its passage terms and the skills' own words. Null when the
 * guideline has no readable text.
 */
export async function loadItemGuideline({
  query,
  searchTerms,
  sourceId,
}: {
  query: string;
  searchTerms: readonly string[];
  sourceId: string;
}): Promise<ItemGuideline | null> {
  const sources = await findCurrentSources([sourceId]);
  const current = sources.get(sourceId);

  if (!current?.extractedText) {
    return null;
  }

  const pages = toLinkedSourcePages({
    index: 0,
    isGuideline: true,
    source: { ...current, text: current.extractedText },
  });

  const [labels = []] = selectLawArticles({
    laws: [{ bringsNext: true, hints: [], pages, terms: searchTerms }],
    maxCharacters: ITEM_GUIDELINE_CHARACTERS,
    query,
  });

  const picked = pickLawPages({ labels, pages });

  if (picked.length === 0) {
    return null;
  }

  return {
    source: { contentHash: current.contentHash, sourceId: current.id },
    sources: formatMaterialPages(picked),
  };
}
