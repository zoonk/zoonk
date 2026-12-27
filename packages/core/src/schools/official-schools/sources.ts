import { type Stage } from "../places/place-schema";
import { type OfficialSchoolLine, toLine } from "./official-school";

type Row = Record<string, string | undefined>;

/** One publisher's own file. Null for a line of a school that's closed, or that isn't one. */
export type OfficialList = {
  authority: string;
  delimiter: string;
  read: (row: Row, stages: readonly Stage[]) => OfficialSchoolLine | null;
  /** The publisher's second file, when that's where it says what each school teaches. */
  readStages?: (row: Row) => { number: string; stages: string[] };
  /** The place whose grades its lines name. */
  stagesOf: string;
};

function text(row: Row, name: string): string {
  return row[name]?.trim() ?? "";
}

function isYes(row: Row, name: string): boolean {
  return ["1", "Yes"].includes(text(row, name));
}

const CCD_GRADES = {
  G_10_OFFERED: "10",
  G_11_OFFERED: "11",
  G_12_OFFERED: "12",
  G_1_OFFERED: "1",
  G_2_OFFERED: "2",
  G_3_OFFERED: "3",
  G_4_OFFERED: "4",
  G_5_OFFERED: "5",
  G_6_OFFERED: "6",
  G_7_OFFERED: "7",
  G_8_OFFERED: "8",
  G_9_OFFERED: "9",
  G_KG_OFFERED: "K",
  G_PK_OFFERED: "PK",
} as const;

/** The private survey's own numbers for grades: 2 is before kindergarten, 6 is first grade. */
const PSS_FIRST = 6;
/** Open, new, opened again, or in another district. */
const CCD_OPEN = new Set(["1", "3", "4", "5", "8"]);

const PSS_GRADES = new Map([
  ...[...Array.from({ length: 12 }).keys()].map((grade): [number, string] => [
    PSS_FIRST + grade,
    String(grade + 1),
  ]),
  [2, "PK"],
  [3, "K"],
]);

function listPssGrades(row: Row): string[] {
  const lowest = Number(text(row, "LOGR2024"));
  const highest = Number(text(row, "HIGR2024"));

  return [...PSS_GRADES].flatMap(([code, key]) => (code >= lowest && code <= highest ? [key] : []));
}

/** How many students each stage has. */
const INEP_STAGES = {
  QT_MAT_FUND_AF: "anos-finais",
  QT_MAT_FUND_AI: "anos-iniciais",
  QT_MAT_INF_CRE: "creche",
  QT_MAT_INF_PRE: "pre-escola",
  QT_MAT_MED: "medio",
} as const;

const INEP_WORDS = new Map([
  ["ANTONIO", "ANTÔNIO"],
  ["BASICA", "BÁSICA"],
  ["BASICO", "BÁSICO"],
  ["COL", "COLÉGIO"],
  ["COLEGIO", "COLÉGIO"],
  ["EDUCACAO", "EDUCAÇÃO"],
  ["ENS", "ENSINO"],
  ["ESC", "ESCOLA"],
  ["EST", "ESTADUAL"],
  ["FUND", "FUNDAMENTAL"],
  ["INF", "INFANTIL"],
  ["JOAO", "JOÃO"],
  ["JOSE", "JOSÉ"],
  ["MED", "MÉDIO"],
  ["MEDIO", "MÉDIO"],
  ["MUL", "MUNICIPAL"],
  ["MUN", "MUNICIPAL"],
  ["PROF", "PROFESSOR"],
  ["PROFA", "PROFESSORA"],
  ["PROFª", "PROFESSORA"],
  ["PROFº", "PROFESSOR"],
  ["SAO", "SÃO"],
]);

/** The census shortens words that everyone types whole, and drops the accents of the ones they read every day. */
function spellOut(name: string): string {
  return name
    .split(/\s+/u)
    .map((word) => INEP_WORDS.get(word.replace(/\.$/u, "")) ?? word)
    .join(" ");
}

const INEP_WORKING = "1";
const INEP_PRIVATE = "4";

const GIAS_PRIVATE = "3";
const GIAS_WELSH = "6";
/** Universities, and places that aren't schools. */
const GIAS_OTHERS = new Set(["2", "9"]);

function listGradesByAge(stages: readonly Stage[], { from, to }: { from: number; to: number }) {
  return stages.flatMap(({ grades }) =>
    grades.filter(({ age }) => age >= from && age < to).map(({ key }) => key),
  );
}

export const OFFICIAL_LISTS = {
  /** England and Wales: Get Information about Schools, "all establishment data". */
  gias: {
    authority: "GIAS",
    delimiter: ",",
    read: (row, stages) => {
      const group = text(row, "EstablishmentTypeGroup (code)");
      const isOpen = text(row, "EstablishmentStatus (name)").startsWith("Open");

      const ages = {
        from: Number(text(row, "StatutoryLowAge")),
        to: Number(text(row, "StatutoryHighAge")),
      };

      return isOpen && !GIAS_OTHERS.has(group)
        ? toLine({
            email: null,
            isPublic: group !== GIAS_PRIVATE,
            name: text(row, "EstablishmentName"),
            number: text(row, "URN"),
            phone: text(row, "TelephoneNum") || null,
            place: group === GIAS_WELSH ? "GB-WLS" : "GB-ENG",
            region: null,
            stages: ages.to ? listGradesByAge(stages, ages) : [],
            town: text(row, "Town") || text(row, "Locality"),
          })
        : null;
    },
    stagesOf: "GB-ENG",
  },
  /** Brazil: the school census's microdata, the table of schools and the one of enrollments. */
  inep: {
    authority: "INEP",
    delimiter: ";",
    read: (row) =>
      text(row, "TP_SITUACAO_FUNCIONAMENTO") === INEP_WORKING
        ? toLine({
            email: null,
            isPublic: text(row, "TP_DEPENDENCIA") !== INEP_PRIVATE,
            name: spellOut(text(row, "NO_ENTIDADE")),
            number: text(row, "CO_ENTIDADE"),
            phone:
              [text(row, "NU_DDD"), text(row, "NU_TELEFONE")].filter(Boolean).join(" ") || null,
            place: `BR-${text(row, "SG_UF")}`,
            region: text(row, "SG_UF"),
            stages: [],
            town: text(row, "NO_MUNICIPIO"),
          })
        : null,
    readStages: (row) => ({
      number: text(row, "CO_ENTIDADE"),
      stages: Object.entries(INEP_STAGES).flatMap(([column, key]) =>
        Number(text(row, column)) > 0 ? [key] : [],
      ),
    }),
    stagesOf: "BR",
  },
  /** United States, public: the Common Core of Data's school directory. */
  nces: {
    authority: "NCES",
    delimiter: ",",
    read: (row) =>
      CCD_OPEN.has(text(row, "UPDATED_STATUS"))
        ? toLine({
            email: null,
            isPublic: true,
            name: text(row, "SCH_NAME"),
            number: text(row, "NCESSCH"),
            phone: text(row, "PHONE") || null,
            place: `US-${text(row, "LSTATE")}`,
            region: text(row, "LSTATE"),
            stages: Object.entries(CCD_GRADES).flatMap(([column, key]) =>
              isYes(row, column) ? [key] : [],
            ),
            town: text(row, "LCITY"),
          })
        : null,
    stagesOf: "US",
  },
  /** United States, private: the Private School Universe Survey. */
  pss: {
    authority: "NCES private",
    delimiter: ",",
    read: (row) =>
      toLine({
        email: null,
        isPublic: false,
        name: text(row, "PINST"),
        number: text(row, "PPIN"),
        phone: text(row, "PPHONE") || null,
        place: `US-${text(row, "PSTABB")}`,
        region: text(row, "PSTABB"),
        stages: listPssGrades(row),
        town: text(row, "PCITY"),
      }),
    stagesOf: "US",
  },
} as const satisfies Record<string, OfficialList>;

export type OfficialListName = keyof typeof OFFICIAL_LISTS;
