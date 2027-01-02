import { type Curriculum, type CurriculumItem } from "../curricula/curriculum";

type Row = { heading: string; picture: string; text: string; title: string };

/** A curriculum with no codes: items under their headings, for one grade of one subject. */
function makeCurriculum({
  framework,
  gradeKey,
  rows,
}: {
  framework: Omit<Curriculum["framework"], "validFrom" | "validTo">;
  gradeKey: string;
  rows: readonly Row[];
}): Curriculum {
  const common = {
    code: null,
    grades: [gradeKey],
    otherCodes: [],
    replacedBy: null,
    subjects: ["math"],
  };

  const headings = [...new Set(rows.map(({ heading }) => heading))];

  const items = headings.flatMap((heading): Omit<CurriculumItem, "order">[] => [
    {
      ...common,
      id: `${framework.id}:${heading}`,
      kind: "heading",
      parent: null,
      shortTitle: null,
      teachable: false,
      text: heading,
    },
    ...rows
      .filter((row) => row.heading === heading)
      .map(({ picture, text, title }) => ({
        ...common,
        id: `${framework.id}:${title}`,
        kind: "statement",
        parent: `${framework.id}:${heading}`,
        picture,
        shortTitle: title,
        teachable: true,
        text,
      })),
  ]);

  return {
    framework: { ...framework, validFrom: null, validTo: null },
    items: items.map((item, order) => ({ ...item, order })),
  };
}

/** England has no codes, so a teacher finds these by their words. */
const ENGLAND = makeCurriculum({
  framework: {
    credit: "Contains public sector information licensed under the Open Government Licence v3.0.",
    id: "seed-england-maths",
    language: "en",
    license: "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
    name: "National curriculum in England",
    place: "GB",
    publisher: "Department for Education",
    source:
      "https://www.gov.uk/government/publications/national-curriculum-in-england-mathematics-programmes-of-study",
    textUse: "show",
    version: "2014",
  },
  gradeKey: "5",
  rows: [
    {
      heading: "Number: place value",
      picture: "odometer",
      text: "read, write, order and compare numbers to at least 1,000,000 and determine the value of each digit",
      title: "Numbers up to a million",
    },
    {
      heading: "Number: multiplication and division",
      picture: "gear pair",
      text: "identify multiples and factors, including finding all factor pairs of a number, and common factors of 2 numbers",
      title: "Factors and multiples",
    },
    {
      heading: "Number: fractions",
      picture: "balance scale",
      text: "compare and order fractions whose denominators are all multiples of the same number",
      title: "Which fraction is bigger?",
    },
    {
      heading: "Number: fractions",
      picture: "pizza",
      text: "identify, name and write equivalent fractions of a given fraction, represented visually, including tenths and hundredths",
      title: "Fractions of the same size",
    },
  ],
});

/** Mexico's text can't be copied into a paid product, so a screen has only our words and a link. */
const MEXICO = makeCurriculum({
  framework: {
    credit: null,
    id: "seed-mexico-matematicas",
    language: "es",
    license: null,
    name: "Programa de la SEP",
    place: "MX",
    publisher: "Secretaría de Educación Pública",
    source: "https://www.gob.mx/sep",
    textUse: "own-words",
    version: "2022",
  },
  gradeKey: "6",
  rows: [
    {
      heading: "Proporcionalidad",
      picture: "recipe card",
      text: "Not shown: see the program.",
      title: "Lo que falta en una tabla que crece al mismo ritmo",
    },
    {
      heading: "Proporcionalidad",
      picture: "price tag",
      text: "Not shown: see the program.",
      title: "Porcentajes de una cantidad",
    },
    {
      heading: "Fracciones",
      picture: "pie",
      text: "Not shown: see the program.",
      title: "Sumar fracciones con distinto denominador",
    },
  ],
});

export const PLACE_CURRICULA = [ENGLAND, MEXICO];
