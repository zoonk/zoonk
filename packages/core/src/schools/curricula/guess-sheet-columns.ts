import { normalizeString } from "@zoonk/utils/string";

type Column = "code" | "grade" | "parent" | "subject" | "text";
export type SheetColumns = Partial<Record<Column, number>>;

/** As people write them at the top of a column, with no accents, in the app's languages. */
const WORDS: Record<Column, readonly string[]> = {
  code: [
    "code",
    "codigo",
    "id",
    "kennung",
    "codice",
    "kod",
    "コード",
    "코드",
    "number",
    "numero",
    "reference",
  ],
  grade: [
    "grade",
    "year",
    "level",
    "ano",
    "serie",
    "grado",
    "curso",
    "annee",
    "niveau",
    "klasse",
    "classe",
    "klasa",
    "sinif",
    "学年",
    "학년",
  ],
  parent: [
    "strand",
    "unit",
    "topic",
    "theme",
    "heading",
    "domain",
    "unidade",
    "eixo",
    "tema",
    "unidad",
    "bloque",
    "domaine",
    "bereich",
    "ambito",
    "dzial",
    "konu",
    "領域",
    "영역",
  ],
  subject: [
    "subject",
    "disciplina",
    "componente",
    "materia",
    "asignatura",
    "matiere",
    "fach",
    "przedmiot",
    "ders",
    "教科",
    "과목",
  ],
  text: [
    "text",
    "standard",
    "objective",
    "skill",
    "statement",
    "description",
    "outcome",
    "habilidade",
    "objetivo",
    "descricao",
    "texto",
    "aprendizaje",
    "descripcion",
    "objectif",
    "competence",
    "ziel",
    "beschreibung",
    "obiettivo",
    "cel",
    "kazanim",
    "目標",
    "목표",
  ],
};

const COLUMNS = ["code", "grade", "parent", "subject", "text"] as const;

function findColumn(heading: string): Column | null {
  const words = normalizeString(heading).split(/[^\p{L}]+/u);
  return COLUMNS.find((column) => words.some((word) => WORDS[column].includes(word))) ?? null;
}

/**
 * Which column is which, by its heading. The longest column that nothing claimed holds the statements,
 * since that's what a curriculum is made of.
 */
export function guessSheetColumns(rows: readonly string[][]): SheetColumns {
  const [headings = [], ...body] = rows;

  const claims = headings.map((heading) => findColumn(heading));

  const byHeading: SheetColumns = Object.fromEntries(
    COLUMNS.flatMap((column) => {
      const index = claims.indexOf(column);
      return index === -1 ? [] : [[column, index] as const];
    }),
  );

  if (byHeading.text !== undefined) {
    return byHeading;
  }

  const taken = new Set(Object.values(byHeading));
  const length = (index: number) => body.reduce((sum, row) => sum + (row[index]?.length ?? 0), 0);

  const [longest] = headings
    .map((_, index) => index)
    .filter((index) => !taken.has(index))
    .toSorted((a, b) => length(b) - length(a));

  return { ...byHeading, text: longest };
}
