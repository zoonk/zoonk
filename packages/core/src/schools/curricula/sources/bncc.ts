import { z } from "zod";
import { type Curriculum, type CurriculumFramework, type CurriculumItem } from "../curriculum";
import bnccNames from "./bncc-names.json" with { type: "json" };

/** By code: our title and its picture. */
const names = z.record(z.string(), z.tuple([z.string(), z.string()])).parse(bnccNames);

const named = z.object({ id: z.string(), nome: z.string() });
const statement = z.object({ codigo: z.string(), texto: z.string() });

const ids = z.array(z.string());
const years = z.array(z.int());

const computingSkill = statement.extend({ anos: years, eixo: z.string() });

const primarySkill = statement.extend({
  anos: years,
  componente: z.string(),
  organizacao: z.object({
    eixo: z.string().optional(),
    pratica_linguagem: z.string().optional(),
    unidade_tematica: z.string().optional(),
  }),
});

const highSkill = statement.extend({
  area: z.string(),
  campos_atuacao_social: ids.nullable(),
  competencias_especificas: ids,
  componente: z.string().nullable(),
});

const competency = z.object({ id: z.string(), texto: z.string() });
const earlyGoal = statement.extend({ campo_experiencias: z.string(), grupo_etario: z.string() });
const earlyComputing = statement.extend({ eixo: z.string(), grupo_etario: z.string() });
const highComputing = statement.extend({ competencia: z.string() });

/** The files of github.com/bncc-dev/bncc-dados, format schema-v1. */
export const bnccFilesSchema = z.object({
  computing: z.object({
    competencias: z.array(competency),
    eixos: z.array(named),
    habilidades_ef: z.array(computingSkill),
    habilidades_em: z.array(highComputing),
    objetivos_ei: z.array(earlyComputing),
  }),
  early: z.object({ objetivos: z.array(earlyGoal) }),
  high: z.object({ contextos_organizacao: z.array(named), habilidades: z.array(highSkill) }),
  primary: z.object({ contextos_organizacao: z.array(named), habilidades: z.array(primarySkill) }),
  structure: z.object({
    campos_experiencias: z.array(named),
    competencias_especificas: z.array(competency),
  }),
});
type BnccFiles = z.infer<typeof bnccFilesSchema>;

type Leaf = Pick<CurriculumItem, "grades" | "isWriting" | "subjects" | "text"> & {
  code: string;
  kind: string;
  parent: string | null;
};

const AGE_GROUPS: Record<string, string> = {
  "ei-grupo-01": "bebes",
  "ei-grupo-02": "bem-pequenas",
  "ei-grupo-03": "pequenas",
};

const SUBJECTS: Record<string, string[]> = {
  "ef-comp-ar": ["art"],
  "ef-comp-ci": ["science"],
  "ef-comp-ef": ["physical-education"],
  "ef-comp-er": ["religion"],
  "ef-comp-ge": ["geography"],
  "ef-comp-hi": ["history"],
  "ef-comp-li": ["english"],
  "ef-comp-lp": ["portuguese"],
  "ef-comp-ma": ["math"],
  "ei-campo-cg": ["body"],
  "ei-campo-ef": ["listening-and-speaking"],
  "ei-campo-eo": ["self-and-others"],
  "ei-campo-et": ["space-and-time"],
  "ei-campo-ts": ["sounds-and-colors"],
  "em-area-chs": ["history", "geography", "sociology", "philosophy"],
  "em-area-cnt": ["biology", "physics", "chemistry"],
  "em-area-lgg": ["portuguese", "art", "physical-education", "english"],
  "em-area-mat": ["math"],
  "em-comp-lp": ["portuguese"],
};

/** What the first nine years call the practice of writing in Portuguese. */
const WRITING_PRACTICES = /^(?:Escrita|Produção de textos)\b/u;
/** They sit there, and what they ask is to read or to act. */
const NOT_WRITTEN = new Set(["EF04LP25", "EF35LP26", "EF35LP27"]);
/** High school has no such heading. These are the ones that ask for a text of the student's own. */
const WRITTEN_IN_HIGH_SCHOOL = new Set([
  "EM13LP15",
  "EM13LP17",
  "EM13LP34",
  "EM13LP45",
  "EM13LP53",
  "EM13LP54",
]);

const HIGH_SCHOOL = ["EM1", "EM2", "EM3"];
const CREDIT = "Textos da BNCC reunidos por bncc.dev (mantido pela Profy), licença CC BY 4.0.";

function find<T>(record: Record<string, T>, key: string): T {
  const value = record[key];

  if (value === undefined) {
    throw new Error(`The BNCC files name something new: ${key}`);
  }

  return value;
}

function toNames(...lists: { id: string; nome: string }[][]): Record<string, string> {
  return Object.fromEntries(lists.flat().map(({ id, nome }) => [id, nome]));
}

function buildItems({
  headings,
  leaves,
}: {
  headings: Record<string, string>;
  leaves: Leaf[];
}): CurriculumItem[] {
  const shared = { otherCodes: [], replacedBy: null };
  const byParent = Map.groupBy(leaves, ({ parent }) => parent);

  const parents = [...byParent].flatMap(([id, children]) =>
    id === null
      ? []
      : [
          {
            ...shared,
            code: null,
            grades: [...new Set(children.flatMap(({ grades }) => grades))],
            id,
            kind: "agrupamento",
            parent: null,
            shortTitle: null,
            subjects: [...new Set(children.flatMap(({ subjects }) => subjects))],
            teachable: false,
            text: find(headings, id),
          },
        ],
  );

  const items = leaves.map((leaf) => {
    const [shortTitle, picture] = find(names, leaf.code);
    return { ...shared, ...leaf, id: leaf.code, picture, shortTitle, teachable: true };
  });

  return [...parents, ...items].map((item, order) => ({ ...item, order }));
}

function listEarlyChildhood({ early }: BnccFiles): Leaf[] {
  return early.objetivos.map(
    ({ campo_experiencias: field, codigo, grupo_etario: group, texto }) => ({
      code: codigo,
      grades: [find(AGE_GROUPS, group)],
      kind: "objetivo de aprendizagem",
      parent: field,
      subjects: find(SUBJECTS, field),
      text: texto,
    }),
  );
}

function listPrimary({ primary }: BnccFiles): Leaf[] {
  const headings = toNames(primary.contextos_organizacao);

  return primary.habilidades.map((skill) => {
    const { eixo, pratica_linguagem: practice, unidade_tematica: unit } = skill.organizacao;

    const isWriting =
      practice !== undefined &&
      WRITING_PRACTICES.test(find(headings, practice)) &&
      !NOT_WRITTEN.has(skill.codigo);

    return {
      code: skill.codigo,
      grades: skill.anos.map(String),
      ...(isWriting && { isWriting }),
      kind: "habilidade",
      parent: practice ?? unit ?? eixo ?? null,
      subjects: find(SUBJECTS, skill.componente),
      text: skill.texto,
    };
  });
}

function listHighSchool({ high }: BnccFiles): Leaf[] {
  return high.habilidades.map((skill) => ({
    code: skill.codigo,
    grades: HIGH_SCHOOL,
    ...(WRITTEN_IN_HIGH_SCHOOL.has(skill.codigo) && { isWriting: true }),
    kind: "habilidade",
    parent: skill.campos_atuacao_social?.[0] ?? skill.competencias_especificas[0] ?? null,
    subjects: find(SUBJECTS, skill.componente ?? skill.area),
    text: skill.texto,
  }));
}

function listComputing({ computing }: BnccFiles): Leaf[] {
  const shared = { kind: "habilidade", subjects: ["computing"] };

  return [
    ...computing.objetivos_ei.map((skill) => ({
      ...shared,
      code: skill.codigo,
      grades: [find(AGE_GROUPS, skill.grupo_etario)],
      parent: skill.eixo,
      text: skill.texto,
    })),
    ...computing.habilidades_ef.map((skill) => ({
      ...shared,
      code: skill.codigo,
      grades: skill.anos.map(String),
      parent: skill.eixo,
      text: skill.texto,
    })),
    ...computing.habilidades_em.map((skill) => ({
      ...shared,
      code: skill.codigo,
      grades: HIGH_SCHOOL,
      parent: skill.competencia,
      text: skill.texto,
    })),
  ];
}

const SHARED: Omit<CurriculumFramework, "id" | "name" | "source" | "validFrom" | "version"> = {
  credit: CREDIT,
  language: "pt",
  license: "https://creativecommons.org/licenses/by/4.0/",
  place: "BR",
  publisher: "Ministério da Educação",
  textUse: "show",
  validTo: null,
};

export function readBncc(files: BnccFiles): Curriculum[] {
  const { computing, high, primary, structure } = files;

  const headings = {
    ...toNames(
      structure.campos_experiencias,
      primary.contextos_organizacao,
      high.contextos_organizacao,
      computing.eixos,
    ),
    ...Object.fromEntries(
      [...structure.competencias_especificas, ...computing.competencias].map(({ id, texto }) => [
        id,
        texto,
      ]),
    ),
  };

  return [
    {
      framework: {
        ...SHARED,
        id: "bncc-2018",
        name: "Base Nacional Comum Curricular",
        source: "https://basenacionalcomum.mec.gov.br/",
        validFrom: null,
        version: "2018",
      },
      items: buildItems({
        headings,
        leaves: [...listEarlyChildhood(files), ...listPrimary(files), ...listHighSchool(files)],
      }),
    },
    {
      framework: {
        ...SHARED,
        id: "computacao-2022",
        name: "BNCC Computação",
        source:
          "https://www.gov.br/mec/pt-br/cne/pdf/pareceres-do-cne/ceb/2022/anexo-ao-parecer-cneceb-no-2-2022-bncc-computacao.pdf",
        validFrom: null,
        version: "2022",
      },
      items: buildItems({ headings, leaves: listComputing(files) }),
    },
  ];
}
