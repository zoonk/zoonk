import { describe, expect, it } from "vitest";
import {
  type LawPage,
  interleaveLinkedPages,
  pickLawPages,
  selectLawArticles,
  toLinkedSourcePages,
} from "./law-pages";
import { PAGE_BREAK, PDF_CONTENT_TYPE } from "./source-contract";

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

/** A page of the guideline's body: about recurrent pregnancy loss, but not about its definition. */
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

/** In the lesson's language, which shares words with the Spanish abstract but not with the guideline. */
const LESSON_QUERY =
  "Caracterização de perdas gestacionais recorrentes: número, documentação e idade gestacional das perdas";

function pageTexts({ labels, pages }: { labels: readonly string[]; pages: readonly LawPage[] }) {
  return pickLawPages({ labels, pages }).map((page) => page.text);
}

describe(selectLawArticles, () => {
  it("reads a guideline's definition page, never its cover, annex list or abstract in another language", () => {
    const pages = guideline("eshre");

    const [labels = []] = selectLawArticles({
      laws: [{ hints: [], isGuideline: true, pages, terms: PASSAGE_TERMS }],
      maxCharacters: 4000,
      query: LESSON_QUERY,
    });

    const texts = pageTexts({ labels, pages });

    expect(texts[0]).toBe(DEFINITION);
    expect(texts).not.toContain(COVER);
    expect(texts).not.toContain(ANNEXES);
    expect(texts).not.toContain(SPANISH_ABSTRACT);
  });

  it("puts each guideline's definition first when a reader's room holds only two pages", () => {
    const asrm = guideline("asrm");
    const eshre = guideline("eshre");

    const [asrmLabels = [], eshreLabels = []] = selectLawArticles({
      laws: [
        { hints: [], isGuideline: true, pages: asrm, terms: PASSAGE_TERMS },
        { hints: [], isGuideline: true, pages: eshre, terms: PASSAGE_TERMS },
      ],
      query: LESSON_QUERY,
    });

    const read = interleaveLinkedPages([
      pickLawPages({ labels: asrmLabels, pages: asrm }),
      pickLawPages({ labels: eshreLabels, pages: eshre }),
    ]).slice(0, 2);

    expect(read.map((page) => [page.sourceId, page.text])).toStrictEqual([
      ["asrm", DEFINITION],
      ["eshre", DEFINITION],
    ]);
  });
});
