import { type LawArticlePiece, splitLawArticlePieces, toArticleNumber } from "./law-articles";
import {
  type MaterialPage,
  type MaterialSource,
  formatMaterialPages,
  rankPages,
  toSourcePages,
  toTerms,
} from "./material-pages";

/** What a lesson's planner, writer, reviewer and fixer read of its laws and guidelines, labels included. */
export const LESSON_LAW_CHARACTERS = 12_000;

export type LawPage = {
  /** Null for a text that isn't written in articles. */
  article: Pick<LawArticlePiece, "documentPart" | "number"> | null;
  label: string;
  page: MaterialPage;
};

function toArticlePages({
  index,
  pieces,
  source,
}: {
  index: number;
  pieces: readonly LawArticlePiece[];
  source: MaterialSource;
}): LawPage[] {
  return pieces.map((piece, position) => ({
    article: { documentPart: piece.documentPart, number: piece.number },
    label: piece.label,
    page: {
      page: null,
      ref: `S${index + 1}:${position + 1}`,
      sourceHash: source.contentHash,
      sourceId: source.id,
      text: piece.text,
      title: `${source.title}, ${piece.label}`,
      unit: "section",
    },
  }));
}

function toPageLabel(page: MaterialPage): string {
  return `${page.unit} ${page.ref.split(":").at(-1)}`;
}

/**
 * A guideline's sections: it isn't written in articles, so a numbered list in it is never read as
 * one.
 */
function toGuidelinePages({ index, source }: { index: number; source: MaterialSource }): LawPage[] {
  return toSourcePages({ index, source }).map((page) => ({
    article: null,
    label: toPageLabel(page),
    page,
  }));
}

/** The pages of a source linked to a lesson: a guideline's sections or a law's articles. */
export function toLinkedSourcePages({
  index,
  isGuideline,
  source,
}: {
  index: number;
  isGuideline: boolean;
  source: MaterialSource;
}): LawPage[] {
  return isGuideline ? toGuidelinePages({ index, source }) : toLawPages({ index, source });
}

/** A law's article pages, or its ordinary pages when it isn't written in articles. */
export function toLawPages({
  index,
  source,
}: {
  index: number;
  source: MaterialSource;
}): LawPage[] {
  const pieces = splitLawArticlePieces(source.text);

  return pieces
    ? toArticlePages({ index, pieces, source })
    : toSourcePages({ index, source }).map((page) => ({
        article: null,
        label: toPageLabel(page),
        page,
      }));
}

export type LawToSelect = {
  /**
   * A guideline is read by its terms alone, which are in its language, and each word counts more
   * the fewer of its pages hold it, so a cover, a contents page or an abstract in another language
   * never wins on the subject's name. Only pages close to its best are read, and each brings the
   * one after it: a recommendation often continues past the page its terms are on.
   */
  isGuideline?: boolean;
  /** Articles the lesson is about, such as "Art. 4º"; they only pick text. */
  hints: readonly string[];
  pages: readonly LawPage[];
  /** In the source's language, which can differ from the lesson's. */
  terms: readonly string[];
};

/** Pages sharing a label, such as a revoked wording kept beside its new one, are read together. */
type LabeledUnit = {
  article: LawPage["article"];
  cost: number;
  label: string;
  law: number;
  position: number;
  text: string;
};

type Selection = { chosen: ReadonlySet<LabeledUnit>; left: number };

function toUnits({ law, pages }: { law: number; pages: readonly LawPage[] }): LabeledUnit[] {
  return [...Map.groupBy(pages, (page) => page.label).entries()].map(
    ([label, group], position) => ({
      article: group[0]?.article ?? null,
      cost: formatMaterialPages(group.map((page) => page.page)).length,
      label,
      law,
      position,
      text: group.map((page) => page.page.text).join("\n"),
    }),
  );
}

type RankedUnit = { score: number; unit: LabeledUnit };

function rankUnits({ query, units }: { query: string; units: readonly LabeledUnit[] }) {
  return rankPages({ minShared: 0, pages: units, query }).map(({ page, score }) => ({
    score,
    unit: page,
  }));
}

/** Below this share of the best page's score, a guideline's page states little the lesson needs. */
const MIN_GUIDELINE_SHARE = 0.25;

/**
 * Each word's weight is how much it tells the pages apart: near nothing for a word on every page.
 */
function rankGuidelineUnits({
  query,
  terms,
  units,
}: {
  query: string;
  terms: readonly string[];
  units: readonly LabeledUnit[];
}): RankedUnit[] {
  const pageWords = units.map((unit) => toTerms(unit.text));

  const weights = [...toTerms(terms.length > 0 ? terms.join(" ") : query)].flatMap((word) => {
    const holding = pageWords.filter((words) => words.has(word)).length;
    return holding > 0 ? [{ weight: Math.log((units.length + 1) / holding), word }] : [];
  });

  const scored = units.map((unit, index) => ({
    score: weights
      .filter(({ word }) => pageWords[index]?.has(word))
      .reduce((sum, { weight }) => sum + weight, 0),
    unit,
  }));

  const best = Math.max(0, ...scored.map(({ score }) => score));

  return scored
    .filter(({ score }) => score > 0 && score >= best * MIN_GUIDELINE_SHARE)
    .toSorted((first, second) => second.score - first.score);
}

/** Each text's scores as shares of its best, so every linked text's best pages come first. */
function toShares(ranked: readonly RankedUnit[]): RankedUnit[] {
  const best = Math.max(0, ...ranked.map(({ score }) => score));
  return ranked.map(({ score, unit }) => ({ score: best > 0 ? score / best : 0, unit }));
}

function toQuery({ law, query }: { law: LawToSelect; query: string }): string {
  return [query, ...law.terms].join(" ");
}

function rankLaw({
  law,
  query,
  units,
}: {
  law: LawToSelect;
  query: string;
  units: readonly LabeledUnit[];
}): RankedUnit[] {
  return toShares(
    law.isGuideline
      ? rankGuidelineUnits({ query, terms: law.terms, units })
      : rankUnits({ query: toQuery({ law, query }), units }),
  );
}

type FollowUnit = (unit: LabeledUnit) => LabeledUnit | null;

function addOne({ selection, unit }: { selection: Selection; unit: LabeledUnit }): Selection {
  return selection.chosen.has(unit) || unit.cost > selection.left
    ? selection
    : { chosen: new Set([...selection.chosen, unit]), left: selection.left - unit.cost };
}

function add({
  follow = () => null,
  selection,
  units,
}: {
  follow?: FollowUnit;
  selection: Selection;
  units: readonly LabeledUnit[];
}) {
  return units.reduce<Selection>((current, unit) => {
    const added = addOne({ selection: current, unit });
    const next = added === current ? null : follow(unit);

    return next ? addOne({ selection: added, unit: next }) : added;
  }, selection);
}

/** The hinted article in the text's first part that has it: "Art. 1" of the law, not of an amendment. */
function findHintedArticle({
  hint,
  units,
}: {
  hint: string;
  units: readonly LabeledUnit[];
}): LabeledUnit[] {
  const number = toArticleNumber(hint);
  const matching = units.filter((unit) => number !== null && unit.article?.number === number);
  const part = Math.min(...matching.map((unit) => unit.article?.documentPart ?? 1));

  return matching.filter((unit) => unit.article?.documentPart === part);
}

function addHinted({
  query,
  selection,
  units,
}: {
  query: string;
  selection: Selection;
  units: readonly LabeledUnit[];
}): Selection {
  const missing = units.filter((unit) => !selection.chosen.has(unit));
  const cost = missing.reduce((sum, unit) => sum + unit.cost, 0);

  if (cost <= selection.left) {
    return add({ selection, units: missing });
  }

  return add({ selection, units: rankUnits({ query, units }).map(({ unit }) => unit) });
}

/**
 * The labels each law's lesson reads, in the order picked: its hinted articles whole first, then
 * its pages ranked by the lesson's terms, every text's best before any text's next, within the
 * lesson's budget.
 */
export function selectLawArticles({
  laws,
  maxCharacters = LESSON_LAW_CHARACTERS,
  query,
}: {
  laws: readonly LawToSelect[];
  maxCharacters?: number;
  query: string;
}): string[][] {
  const units = laws.map((law, index) => toUnits({ law: index, pages: law.pages }));

  const hinted = laws.reduce<Selection>(
    (selection, law, index) =>
      law.hints.reduce(
        (current, hint) =>
          addHinted({
            query: toQuery({ law, query }),
            selection: current,
            units: findHintedArticle({ hint, units: units[index] ?? [] }),
          }),
        selection,
      ),
    { chosen: new Set(), left: maxCharacters },
  );

  const ranked = laws
    .flatMap((law, index) => rankLaw({ law, query, units: units[index] ?? [] }))
    .toSorted(
      (first, second) =>
        second.score - first.score ||
        first.unit.law - second.unit.law ||
        first.unit.position - second.unit.position,
    );

  const follow: FollowUnit = (unit) =>
    laws[unit.law]?.isGuideline ? (units[unit.law]?.[unit.position + 1] ?? null) : null;

  const { chosen } = add({ follow, selection: hinted, units: ranked.map(({ unit }) => unit) });
  const picked = [...chosen];

  return laws.map((_, index) =>
    picked.filter((unit) => unit.law === index).map((unit) => unit.label),
  );
}

/** How much of the lesson's budget the pages of `labels` take, as `selectLawArticles` counts it. */
export function measureLawPages({
  labels,
  pages,
}: {
  labels: readonly string[];
  pages: readonly LawPage[];
}): number {
  return toUnits({ law: 0, pages })
    .filter((unit) => labels.includes(unit.label))
    .reduce((total, unit) => total + unit.cost, 0);
}

/** The pages of `labels`, read from the law's current text in the order they were picked. */
export function pickLawPages({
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
export function interleaveLinkedPages(
  linked: readonly (readonly MaterialPage[])[],
): MaterialPage[] {
  const longest = Math.max(0, ...linked.map((pages) => pages.length));

  return Array.from({ length: longest }, (_, position) =>
    linked.flatMap((pages) => pages[position] ?? []),
  ).flat();
}
