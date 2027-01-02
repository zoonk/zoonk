import {
  LESSON_LAW_CHARACTERS,
  type LawPage,
  measureLawPages,
  selectLawArticles,
} from "./law-pages";
import { type MaterialPage } from "./material-pages";

/** The pages of `labels`, read from the law's current text in the order they were picked. */
function pickLawPages({
  labels,
  pages,
}: {
  labels: readonly string[];
  pages: readonly LawPage[];
}): MaterialPage[] {
  return [...new Set(labels)].flatMap((label) =>
    pages.filter((page) => page.label === label).map((page) => page.page),
  );
}

/** Each linked text's first pick, then each one's second, so a short read keeps every text's best. */
function interleaveLinkedPages(linked: readonly (readonly MaterialPage[])[]): MaterialPage[] {
  const longest = Math.max(0, ...linked.map((pages) => pages.length));

  return Array.from({ length: longest }, (_, position) =>
    linked.flatMap((pages) => pages[position] ?? []),
  ).flat();
}

type LinkedText = {
  /** A law's labels picked when it was linked; a guideline's are picked when read. */
  articles: readonly string[];
  isGuideline: boolean;
  pages: readonly LawPage[];
  terms: readonly string[];
};

/**
 * What a reader of linked texts reads: a law's articles as picked when it was linked, since an
 * article keeps its number, and a guideline's pages picked now by its terms in the rest of the
 * budget, since a revision at the same address renumbers its pages.
 */
export function readLinkedPages({
  linked,
  maxCharacters = LESSON_LAW_CHARACTERS,
  query,
}: {
  linked: readonly LinkedText[];
  maxCharacters?: number;
  query: string;
}): MaterialPage[] {
  const guidelines = linked.filter((text) => text.isGuideline);

  const used = linked
    .filter((text) => !text.isGuideline)
    .reduce(
      (total, text) => total + measureLawPages({ labels: text.articles, pages: text.pages }),
      0,
    );

  const picked = selectLawArticles({
    laws: guidelines.map((text) => ({ ...text, picked: [] })),
    maxCharacters: Math.max(0, maxCharacters - used),
    query,
  });

  return interleaveLinkedPages(
    linked.map((text) =>
      pickLawPages({
        labels: text.isGuideline ? (picked[guidelines.indexOf(text)] ?? []) : text.articles,
        pages: text.pages,
      }),
    ),
  );
}
