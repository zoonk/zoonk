import { describe, expect, it } from "vitest";
import { type LawPage, toLinkedSourcePages } from "./law-pages";
import { readLinkedPages } from "./linked-pages";
import { PAGE_BREAK } from "./source-contract";
import { PDF_CONTENT_TYPE } from "./source-limits";

const COVER = [
  "Recurrent Pregnancy Loss",
  "Guideline of European Society of Human Reproduction and Embryology",
  "Update 2022",
  "ESHRE Recurrent Pregnancy Loss Guideline Development Group",
  "www.eshre.eu/guidelines",
].join("\n");

const ANNEXES = [
  "Annex 7: Literature study: flowcharts, list of excluded studies",
  "Annex 8: Evidence tables",
  "Separate document",
].join("\n");

const SPANISH_ABSTRACT = [
  "Pérdida gestacional recurrente: opinión de comité",
  "Se analizan las estrategias actuales para la evaluación y el tratamiento de la pérdida gestacional recurrente.",
  "Este documento sustituye al anterior, publicado por última vez en 2012.",
].join("\n");

const DEFINITION = [
  "In conclusion and after significant debate in the GDG, the definition of RPL is set as follows:",
  "A diagnosis of Recurrent Pregnancy Loss (RPL) could be considered after the loss of two or more pregnancies.",
  "A pregnancy in the definition is confirmed at least by either serum or urine b-hCG, i.e. including non-visualized pregnancy losses (biochemical pregnancy losses).",
  "Pregnancy losses both after spontaneous conception and after ART treatments should be included in the definition, at any gestational age before viability.",
].join("\n");

function bodyPage(topic: string): string {
  return Array.from(
    { length: 12 },
    () =>
      `For couples with recurrent pregnancy loss, the guideline group reviewed studies on ${topic} and the strength of their evidence.`,
  ).join(" ");
}

const BODY_TOPICS = [
  "thyroid screening",
  "uterine anomalies",
  "progesterone support",
  "lifestyle factors",
  "male factors",
  "psychological support",
];

function guideline(id: string): LawPage[] {
  const pages = [
    COVER,
    ANNEXES,
    ...BODY_TOPICS.slice(0, 3).map((topic) => bodyPage(topic)),
    DEFINITION,
    ...BODY_TOPICS.slice(3).map((topic) => bodyPage(topic)),
    SPANISH_ABSTRACT,
  ];

  return toLinkedSourcePages({
    index: 0,
    isGuideline: true,
    source: {
      contentHash: `${id}-hash`,
      id,
      mimeType: PDF_CONTENT_TYPE,
      text: pages.join(PAGE_BREAK),
      title: "Recurrent pregnancy loss",
    },
  });
}

const PASSAGE_TERMS = [
  "definition of recurrent pregnancy loss",
  "number of pregnancy losses",
  "gestational age at loss",
  "biochemical pregnancy loss",
];

const PORTUGUESE_LESSON_QUERY =
  "Caracterização de perdas gestacionais recorrentes: número, documentação e idade gestacional das perdas";

function guidelineLink(pages: readonly LawPage[]) {
  return { articles: [], isGuideline: true, pages, terms: PASSAGE_TERMS };
}

describe(readLinkedPages, () => {
  it("reads a guideline's definition page, never its cover, annex list or abstract in another language", () => {
    const texts = readLinkedPages({
      linked: [guidelineLink(guideline("eshre"))],
      maxCharacters: 4000,
      query: PORTUGUESE_LESSON_QUERY,
    }).map((page) => page.text);

    expect(texts[0]).toBe(DEFINITION);
    expect(texts).not.toContain(COVER);
    expect(texts).not.toContain(ANNEXES);
    expect(texts).not.toContain(SPANISH_ABSTRACT);
  });

  it("puts each guideline's definition first when a reader's room holds only two pages", () => {
    const read = readLinkedPages({
      linked: [guidelineLink(guideline("asrm")), guidelineLink(guideline("eshre"))],
      query: PORTUGUESE_LESSON_QUERY,
    }).slice(0, 2);

    expect(read.map((page) => [page.sourceId, page.text])).toStrictEqual([
      ["asrm", DEFINITION],
      ["eshre", DEFINITION],
    ]);
  });
});
