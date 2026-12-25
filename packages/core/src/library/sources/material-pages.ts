import { normalizeString } from "@zoonk/utils/string";
import { PAGE_BREAK } from "./source-contract";
import { PDF_CONTENT_TYPE, PPTX_CONTENT_TYPE } from "./source-limits";
import { hasWords } from "./source-read-status";

export type MaterialSource = {
  contentHash: string;
  id: string;
  mimeType: string | null;
  text: string;
  title: string;
};

export type MaterialPage = {
  page: number | null;
  ref: string;
  sourceHash: string;
  sourceId: string;
  text: string;
  title: string;
  unit: "page" | "section" | "slide";
};

const SECTION_CHARACTERS = 2000;
const PARAGRAPH_BREAK = "\n\n";
export const LESSON_MATERIAL_CHARACTERS = 12_000;
const MIN_TERM_LENGTH = 4;
const INDEX_LINE_CHARACTERS = 160;

export function getMaterialUnit(mimeType: string | null): MaterialPage["unit"] {
  if (mimeType === PPTX_CONTENT_TYPE) {
    return "slide";
  }

  return mimeType === PDF_CONTENT_TYPE ? "page" : "section";
}

function splitLongSection(text: string): string[] {
  if (text.length <= SECTION_CHARACTERS) {
    return [text];
  }

  const start = text.slice(0, SECTION_CHARACTERS);
  const line = start.lastIndexOf("\n");
  const boundary = line > 0 ? line : start.lastIndexOf(" ");
  const limit = start.isWellFormed() ? start.length : start.length - 1;
  const end = boundary > 0 ? boundary : limit;

  return [text.slice(0, end), ...splitLongSection(text.slice(end).trimStart())];
}

/** Which section each paragraph is in, by how much text comes before it. */
function toSectionNumbers(paragraphs: readonly string[]): number[] {
  const numbers: number[] = [];

  paragraphs.reduce((total, paragraph) => {
    const before = Math.max(0, total - PARAGRAPH_BREAK.length);
    numbers.push(Math.floor(before / SECTION_CHARACTERS));
    return total + paragraph.length + PARAGRAPH_BREAK.length;
  }, 0);

  return numbers;
}

function toSections(text: string): string[] {
  const paragraphs = text
    .split(/\n\s*\n/u)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => hasWords(paragraph));

  const numbers = toSectionNumbers(paragraphs);

  return Object.values(Object.groupBy(paragraphs, (_, index) => String(numbers[index] ?? 0)))
    .map((group) => (group ?? []).join(PARAGRAPH_BREAK))
    .flatMap((section) =>
      section.length > LESSON_MATERIAL_CHARACTERS
        ? splitLongSection(section).filter((part) => hasWords(part))
        : [section],
    );
}

export function toSourcePages({
  index,
  source,
}: {
  index: number;
  source: MaterialSource;
}): MaterialPage[] {
  const unit = getMaterialUnit(source.mimeType);
  const sourceRef = `S${index + 1}`;

  if (unit === "section") {
    return toSections(source.text).map((text, section) => ({
      page: null,
      ref: `${sourceRef}:${section + 1}`,
      sourceHash: source.contentHash,
      sourceId: source.id,
      text,
      title: source.title,
      unit,
    }));
  }

  return source.text
    .split(PAGE_BREAK)
    .map((text, page) => ({
      page: page + 1,
      ref: `${sourceRef}:${page + 1}`,
      sourceHash: source.contentHash,
      sourceId: source.id,
      text: text.trim(),
      title: source.title,
      unit,
    }))
    .filter((page) => hasWords(page.text));
}

export function toMaterialPages(sources: readonly MaterialSource[]): MaterialPage[] {
  return sources.flatMap((source, index) => toSourcePages({ index, source }));
}

export function toTerms(text: string): Set<string> {
  return new Set(
    normalizeString(text)
      .split(/[^\p{L}\p{N}]+/u)
      .filter((term) => term.length >= MIN_TERM_LENGTH),
  );
}

function countShared({ text, terms }: { text: string; terms: Set<string> }): number {
  return [...toTerms(text)].filter((term) => terms.has(term)).length;
}

type Ranked<TPage> = { page: TPage; position: number; score: number };

type RankedPage = Ranked<MaterialPage>;

/** Most terms shared with `query` first, then in the text's order. */
export function rankPages<TPage extends { text: string }>({
  minShared,
  pages,
  query,
}: {
  minShared: number;
  pages: readonly TPage[];
  query: string;
}): Ranked<TPage>[] {
  const terms = toTerms(query);

  return pages
    .map((page, position) => ({ page, position, score: countShared({ terms, text: page.text }) }))
    .filter((entry) => entry.score >= minShared)
    .toSorted((first, second) => second.score - first.score || first.position - second.position);
}

function fitPages({
  candidates,
  maxCharacters,
  pages,
}: {
  candidates: readonly RankedPage[];
  maxCharacters: number;
  pages: readonly MaterialPage[];
}): MaterialPage[] {
  const picked = candidates.reduce<{ positions: number[]; size: number }>(
    (selection, entry) =>
      selection.size + entry.page.text.length > maxCharacters
        ? selection
        : {
            positions: [...selection.positions, entry.position],
            size: selection.size + entry.page.text.length,
          },
    { positions: [], size: 0 },
  );

  return picked.positions
    .toSorted((first, second) => first - second)
    .flatMap((position) => {
      const page = pages[position];
      return page ? [page] : [];
    });
}

export function selectMaterialPages({
  maxCharacters = LESSON_MATERIAL_CHARACTERS,
  pages,
  query,
}: {
  maxCharacters?: number;
  pages: readonly MaterialPage[];
  query: string;
}): MaterialPage[] {
  const total = pages.reduce((sum, page) => sum + page.text.length, 0);

  if (total <= maxCharacters) {
    return [...pages];
  }

  const ranked = rankPages({ minShared: 1, pages, query });

  const candidates =
    ranked.length > 0 ? ranked : pages.map((page, position) => ({ page, position, score: 0 }));

  return fitPages({ candidates, maxCharacters, pages });
}

export function selectSourcePages({
  maxCharacters,
  minShared,
  pages,
  query,
}: {
  maxCharacters: number;
  minShared: number;
  pages: readonly MaterialPage[];
  query: string;
}): MaterialPage[] {
  return fitPages({ candidates: rankPages({ minShared, pages, query }), maxCharacters, pages });
}

function describePage(page: MaterialPage): string {
  if (page.page === null) {
    return page.title;
  }

  return `${page.title}, ${page.unit} ${page.page}`;
}

export function formatMaterialPages(pages: readonly MaterialPage[]): string {
  return pages
    .map((page) => `<page ref="${page.ref}" of="${describePage(page)}">\n${page.text}\n</page>`)
    .join("\n");
}

function formatMaterialIndex(pages: readonly MaterialPage[]): string {
  return pages
    .map((page) => {
      const line = page.text.replaceAll(/\s+/gu, " ").slice(0, INDEX_LINE_CHARACTERS);
      return `[${describePage(page)}] ${line}`;
    })
    .join("\n");
}

export function formatMaterialOverview({
  maxCharacters,
  pages,
}: {
  maxCharacters: number;
  pages: readonly MaterialPage[];
}): string {
  const full = formatMaterialPages(pages);
  return full.length <= maxCharacters ? full : formatMaterialIndex(pages).slice(0, maxCharacters);
}

export function findMaterialPage({
  pages,
  ref,
}: {
  pages: readonly MaterialPage[];
  ref: string | null;
}): MaterialPage | null {
  return ref ? (pages.find((page) => page.ref === ref.trim()) ?? null) : null;
}
