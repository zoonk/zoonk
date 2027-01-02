import { type LawArticlePiece, isArticlePiece, splitLawArticlePieces } from "./law-articles";
import { listExceptionArticles } from "./law-exceptions";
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

function toOrdinaryPages({ index, source }: { index: number; source: MaterialSource }): LawPage[] {
  return toSourcePages({ index, source }).map((page) => ({
    article: null,
    label: toPageLabel(page),
    page,
  }));
}

/** A guideline isn't written in articles, so a numbered list in it is never read as one. */
export function toLinkedSourcePages({
  index,
  isGuideline,
  source,
}: {
  index: number;
  isGuideline: boolean;
  source: MaterialSource;
}): LawPage[] {
  return isGuideline ? toOrdinaryPages({ index, source }) : toLawPages({ index, source });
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

  return pieces ? toArticlePages({ index, pieces, source }) : toOrdinaryPages({ index, source });
}

export type LawToSelect = {
  isGuideline?: boolean;
  pages: readonly LawPage[];
  /** Labels of the articles picked from the law's index, the most central first. */
  picked: readonly string[];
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
 * A word counts more the fewer pages hold it, so a cover, a contents page or an abstract in another
 * language never wins on the subject's name.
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

function findArticle({ label, units }: { label: string; units: readonly LabeledUnit[] }) {
  return units.filter((unit) => isArticlePiece({ label, piece: unit.label }));
}

/** The articles that hold the exceptions these name, in the same part of the text. */
function findExceptions({
  article,
  units,
}: {
  article: readonly LabeledUnit[];
  units: readonly LabeledUnit[];
}): LabeledUnit[] {
  const numbers = new Set(article.flatMap((unit) => listExceptionArticles(unit.text)));
  const part = article[0]?.article?.documentPart;

  return units.filter(
    (unit) => unit.article?.documentPart === part && numbers.has(unit.article?.number ?? ""),
  );
}

function sumCosts(units: readonly LabeledUnit[]): number {
  return units.reduce((sum, unit) => sum + unit.cost, 0);
}

/**
 * An article with the exceptions it names, whole or not at all: read alone, it states a rule its law
 * takes back. One too long for any budget gives the pieces nearest the query.
 */
function addArticle({
  maxCharacters,
  query,
  selection,
  units,
}: {
  maxCharacters: number;
  query: string;
  selection: Selection;
  units: readonly LabeledUnit[];
}): Selection {
  const missing = units.filter((unit) => !selection.chosen.has(unit));

  if (sumCosts(missing) <= selection.left) {
    return add({ selection, units: missing });
  }

  return sumCosts(units) > maxCharacters
    ? add({ selection, units: rankUnits({ query, units }).map(({ unit }) => unit) })
    : selection;
}

/** Every law's first pick, then every one's second. */
function addPicked({
  laws,
  maxCharacters,
  query,
  units,
}: {
  laws: readonly LawToSelect[];
  maxCharacters: number;
  query: string;
  units: readonly (readonly LabeledUnit[])[];
}): Selection {
  const picks = laws
    .flatMap((law, index) =>
      law.picked.map((label, position) => ({ label, law, position, units: units[index] ?? [] })),
    )
    .toSorted((first, second) => first.position - second.position);

  return picks.reduce<Selection>(
    (selection, pick) => {
      const article = findArticle({ label: pick.label, units: pick.units });

      return addArticle({
        maxCharacters,
        query: toQuery({ law: pick.law, query }),
        selection,
        units: [...new Set([...article, ...findExceptions({ article, units: pick.units })])],
      });
    },
    { chosen: new Set(), left: maxCharacters },
  );
}

/**
 * The labels read of each law, in the order chosen: its picked articles whole first, then pages
 * ranked by the terms for the texts no pick was read from, every text's best before any text's next,
 * within the budget.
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

  const picked = addPicked({ laws, maxCharacters, query, units });
  const pickedFrom = new Set([...picked.chosen].map((unit) => unit.law));

  const ranked = laws
    .flatMap((law, index) =>
      pickedFrom.has(index) ? [] : rankLaw({ law, query, units: units[index] ?? [] }),
    )
    .toSorted(
      (first, second) =>
        second.score - first.score ||
        first.unit.law - second.unit.law ||
        first.unit.position - second.unit.position,
    );

  // A guideline's recommendation often continues past the page its terms are on.
  const follow: FollowUnit = (unit) =>
    laws[unit.law]?.isGuideline ? (units[unit.law]?.[unit.position + 1] ?? null) : null;

  const { chosen } = add({ follow, selection: picked, units: ranked.map(({ unit }) => unit) });
  const labels = [...chosen];

  return laws.map((_, index) =>
    labels.filter((unit) => unit.law === index).map((unit) => unit.label),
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
