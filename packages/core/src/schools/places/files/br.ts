import { type PlaceFile } from "../place-file-schema";
import { type Source } from "../source-schema";
import { numberedGrades } from "./numbered-grades";

const READ_ON = "2026-12-23";
const LDB = "https://www.planalto.gov.br/ccivil_03/leis/l9394.htm";
const AI_RESOLUTION = "https://mecnormas.mec.gov.br/pesquisa/detalhar/15979";

function ldb(at: string): Source {
  return { at, readOn: READ_ON, url: LDB };
}

function aiResolution(at: string): Source {
  return { at: `Resolução CNE/CP 1/2026, ${at}`, readOn: READ_ON, url: AI_RESOLUTION };
}

const CIVIL_HOLIDAYS = {
  at: "art. 1º",
  readOn: READ_ON,
  url: "https://www.planalto.gov.br/ccivil_03/leis/l0662.htm",
};

const EARLY_CHILDHOOD = ["creche", "pre-escola"];
const FUNDAMENTAL = ["anos-iniciais", "anos-finais"];
const YEAR_NAME = { en: "Grade {n}", pt: "{n}º ano" };

const ENEM_HUMANITIES = "Ciências Humanas e suas Tecnologias";
const ENEM_SCIENCES = "Ciências da Natureza e suas Tecnologias";
const SAEB_PAPER = { minutes: 50, subjects: ["portuguese", "math"] };

export const BRAZIL: PlaceFile = {
  absenceNotice: {
    counted: {
      en: "Days attendance was taken, from {from} to {to}",
      pt: "Dias com chamada registrada, de {from} a {to}",
    },
    done: { en: "What the school did", pt: "O que a escola fez" },
    law: "Lei nº 9.394/1996, art. 12, VIII",
    source: ldb("art. 12, VIII"),
    title: { en: "Notice of absences", pt: "Comunicação de faltas" },
    to: { en: "Child protection council", pt: "Conselho Tutelar" },
  },
  // What the resolution limits by grade is generative AI, and telling what was said makes nothing. Art. 22 lets a
  // teacher lead children of the first five grades in anything else.
  ai: [
    { for: EARLY_CHILDHOOD, most: "off", source: aiResolution("art. 21, § 1º") },
    {
      for: ["anos-iniciais"],
      listens: "with-teacher",
      most: "off",
      source: aiResolution("art. 22, § 2º"),
    },
    { for: ["anos-finais"], listens: "on", most: "with-teacher", source: aiResolution("art. 23") },
    // No article sets a limit for this stage alone; § 3º never lets a teacher's oversight go.
    { for: ["medio"], listens: "on", most: "with-teacher", source: aiResolution("art. 18, § 3º") },
  ],
  areas: [
    { key: "languages", name: { en: "Languages", pt: "Linguagens" } },
    { key: "math", name: { en: "Mathematics", pt: "Matemática" } },
    { key: "nature", name: { en: "Natural sciences", pt: "Ciências da Natureza" } },
    { key: "humanities", name: { en: "Humanities", pt: "Ciências Humanas" } },
    { key: "religion", name: { en: "Religious education", pt: "Ensino Religioso" } },
  ],
  attendance: {
    codes: [
      { key: "falta", label: { en: "Away", pt: "Falta" }, meaning: "unexcused", short: "F" },
      {
        key: "falta-justificada",
        label: { en: "Away, with a reason", pt: "Falta justificada" },
        meaning: "excused",
        short: "FJ",
      },
      {
        key: "guarda-religiosa",
        label: { en: "Religious day, made up", pt: "Guarda religiosa, com reposição" },
        leftOut: true,
        meaning: "excused",
        short: "GR",
        source: ldb("art. 7º-A, § 2º"),
      },
      { key: "atraso", label: { en: "Late", pt: "Atraso" }, meaning: "late", short: "A" },
      {
        key: "nao-esperado",
        label: { en: "Not expected", pt: "Dispensa" },
        meaning: "not-expected",
        short: "D",
      },
    ],
    minimums: [
      {
        decides: false,
        for: ["pre-escola"],
        over: "year",
        share: 0.6,
        source: ldb("art. 31, I e IV"),
      },
      { for: [...FUNDAMENTAL, "medio"], over: "year", share: 0.75, source: ldb("art. 24, VI") },
    ],
    taken: [
      { every: "day", for: [...EARLY_CHILDHOOD, "anos-iniciais"] },
      { every: "lesson", for: ["anos-finais", "medio"] },
    ],
    warnAt: { share: 0.3, source: ldb("art. 12, VIII, a") },
  },
  childMissing: [
    {
      name: "Polícia Militar",
      phone: "190",
      source: {
        at: "O que fazer quando alguém desaparece? Não espere 24h",
        readOn: "2026-12-24",
        url: "https://www.gov.br/mj/pt-br/assuntos/noticias/mjsp-lanca-campanha-201cnao-espere-24h201d-para-conscientizar-sobre-o-desaparecimento-de-criancas",
      },
    },
  ],
  code: "BR",
  curricula: [
    { framework: "computacao-2022", subjects: ["computing"] },
    { framework: "bncc-2018" },
  ],
  dayLength: [{ for: ["medio"], minutes: 300 }, { minutes: 240 }],
  // The country has no model of its own: each state's or town's asks for these.
  diary: {
    here: ["P"],
    signs: ["teacher", "principal"],
    source: {
      at: "Parecer CNE/CEB 37/2004",
      readOn: "2026-12-24",
      url: "https://www.gov.br/mec/pt-br/cne/pdf/pareceres-do-cne/ceb/2004/pceb037_04.pdf",
    },
  },
  // Children of 5 learn it in the field of experience that has listening, speaking and first writing.
  earlyWriting: { subjects: ["portuguese", "listening-and-speaking"] },
  exams: [
    {
      for: ["medio"],
      key: "enem",
      kind: "prepared",
      name: "ENEM",
      names: ["ENEM", "Exame Nacional do Ensino Médio"],
      parts: {
        biology: ENEM_SCIENCES,
        chemistry: ENEM_SCIENCES,
        geography: ENEM_HUMANITIES,
        history: ENEM_HUMANITIES,
        math: "Matemática e suas Tecnologias",
        philosophy: ENEM_HUMANITIES,
        physics: ENEM_SCIENCES,
        portuguese: "Linguagens, Códigos e suas Tecnologias",
        sociology: ENEM_HUMANITIES,
      },
      source: {
        readOn: "2026-12-24",
        url: "https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem",
      },
    },
    {
      for: ["5", "9", "EM3"],
      framework: "saeb-2001",
      key: "saeb",
      kind: "listed",
      name: "Saeb",
      // Two blocks for each subject, 25 minutes a block.
      papers: [
        { ...SAEB_PAPER, choices: 4, for: ["5"], questions: 22 },
        { ...SAEB_PAPER, choices: 4, for: ["9"], questions: 26 },
        { ...SAEB_PAPER, choices: 5, for: ["EM3"], questions: 26 },
      ],
      source: {
        at: "Relatório de Resultados do Saeb 2021, volume 1, montagem dos cadernos e aplicação",
        readOn: "2026-12-24",
        url: "https://download.inep.gov.br/educacao_basica/saeb/2021/resultados/relatorio_de_resultados_do_saeb_2021_volume_1.pdf",
      },
    },
  ],
  help: [
    {
      allDay: true,
      name: "CVV",
      phone: "188",
      source: { readOn: READ_ON, url: "https://cvv.org.br/" },
    },
    {
      allDay: true,
      name: "Disque 100",
      phone: "100",
      source: { readOn: READ_ON, url: "https://www.gov.br/mdh/pt-br/disque100" },
    },
  ],
  holidays: [
    {
      key: "new-year",
      name: { en: "New Year’s Day", pt: "Confraternização Universal" },
      on: { day: 1, month: 1 },
      source: CIVIL_HOLIDAYS,
    },
    {
      key: "good-friday",
      name: { en: "Good Friday", pt: "Paixão de Cristo" },
      on: { daysAfterEaster: -2 },
      source: {
        at: "art. 2º",
        readOn: READ_ON,
        url: "https://www.planalto.gov.br/ccivil_03/leis/l9093.htm",
      },
    },
    {
      key: "tiradentes",
      name: { pt: "Tiradentes" },
      on: { day: 21, month: 4 },
      source: CIVIL_HOLIDAYS,
    },
    {
      key: "labor-day",
      name: { en: "Labor Day", pt: "Dia do Trabalho" },
      on: { day: 1, month: 5 },
      source: CIVIL_HOLIDAYS,
    },
    {
      key: "independence",
      name: { en: "Independence Day", pt: "Independência do Brasil" },
      on: { day: 7, month: 9 },
      source: CIVIL_HOLIDAYS,
    },
    {
      key: "aparecida",
      name: { pt: "Nossa Senhora Aparecida" },
      on: { day: 12, month: 10 },
      source: {
        at: "art. 1º",
        readOn: READ_ON,
        url: "https://www.planalto.gov.br/ccivil_03/leis/l6802.htm",
      },
    },
    {
      key: "all-souls",
      name: { en: "All Souls’ Day", pt: "Finados" },
      on: { day: 2, month: 11 },
      source: CIVIL_HOLIDAYS,
    },
    {
      key: "republic",
      name: { en: "Republic Day", pt: "Proclamação da República" },
      on: { day: 15, month: 11 },
      source: CIVIL_HOLIDAYS,
    },
    {
      key: "black-awareness",
      name: {
        en: "Zumbi and Black Awareness Day",
        pt: "Dia Nacional de Zumbi e da Consciência Negra",
      },
      on: { day: 20, month: 11 },
      source: {
        at: "art. 1º",
        readOn: READ_ON,
        url: "https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2023/lei/l14759.htm",
      },
    },
    {
      key: "christmas",
      name: { en: "Christmas", pt: "Natal" },
      on: { day: 25, month: 12 },
      source: CIVIL_HOLIDAYS,
    },
  ],
  languages: ["pt"],
  minimums: [
    { amount: 200, for: EARLY_CHILDHOOD, source: ldb("art. 31, II"), unit: "days" },
    { amount: 800, for: EARLY_CHILDHOOD, source: ldb("art. 31, II"), unit: "hours" },
    { amount: 200, for: [...FUNDAMENTAL, "medio"], source: ldb("art. 24, I"), unit: "days" },
    { amount: 800, for: FUNDAMENTAL, source: ldb("art. 24, I"), unit: "hours" },
    { amount: 1000, for: ["medio"], source: ldb("art. 24, I"), unit: "hours" },
  ],
  parent: "default",
  passing: [
    { for: EARLY_CHILDHOOD, kind: "always", source: ldb("art. 31, I") },
    {
      for: ["1", "2"],
      kind: "always",
      source: {
        at: "Resolução CNE/CEB 7/2010, art. 30, § 1º",
        readOn: READ_ON,
        url: "https://www.gov.br/mec/pt-br/cne/pdf/normas-classificadas-por-assunto/diretrizes-para-a-educacao-basica/rceb007_10.pdf",
      },
    },
    {
      by: "subject",
      council: true,
      kind: "marks",
      recovery: { keep: "better", source: ldb("art. 24, V, e") },
    },
  ],
  privacy: {
    source: {
      at: "Lei 13.709/2018, art. 14, § 1º; Lei 8.069/1990, art. 2º",
      readOn: READ_ON,
      url: "https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm",
    },
    // The law asks for a parent's word under 12. From there any basis of its art. 7 or 11 will do, with the student's best
    // interest first. What we weighed for it: a first name, their work and what their teacher writes of the class, with no
    // ads, no AI that reads what they write, a colleague and our team behind each teacher, and all of it erased on request.
    teacherAlone: {
      from: 13,
      source: {
        at: "Enunciado CD/ANPD nº 1, 22/5/2023; Lei 13.709/2018, art. 14",
        readOn: "2026-12-31",
        url: "https://www.gov.br/anpd/pt-br/assuntos/deliberacoes-do-conselho-diretor-1/cds-ano-2023/cd-11-2023-votos.pdf",
      },
    },
  },
  reportCard: {
    every: "term",
    shows: ["terms", "absences", "attendance", "pass-mark"],
    source: ldb("art. 12, VII"),
  },
  rollOrder: "number",
  scales: [
    { for: EARLY_CHILDHOOD, key: "relatorio", kind: "comment", source: ldb("art. 31, I") },
    { better: "higher", key: "0-10", kind: "number", max: 10, min: 0, pass: 6, step: 0.1 },
  ],
  signing: {
    from: "pt",
    name: "Libras",
    source: { readOn: "2026-12-24", url: "https://vlibras.gov.br/app/index.html" },
    translator: "vlibras",
  },
  stages: [
    {
      grades: [
        { age: 0, key: "bebes", name: { en: "Babies", pt: "Bebês" }, short: "Bebês" },
        {
          age: 2,
          key: "bem-pequenas",
          name: { en: "Toddlers", pt: "Crianças bem pequenas" },
          short: "Bem pequenas",
        },
      ],
      key: "creche",
      name: { en: "Nursery", pt: "Creche" },
    },
    {
      grades: [
        {
          age: 4,
          key: "pequenas",
          name: { en: "Young children", pt: "Crianças pequenas" },
          short: "Pequenas",
        },
      ],
      key: "pre-escola",
      name: { en: "Preschool", pt: "Pré-escola" },
    },
    {
      grades: numberedGrades({ count: 5, firstAge: 6, name: YEAR_NAME }),
      key: "anos-iniciais",
      name: { en: "Primary", pt: "Ensino Fundamental, anos iniciais" },
    },
    {
      grades: numberedGrades({ count: 4, firstAge: 11, firstNumber: 6, name: YEAR_NAME }),
      key: "anos-finais",
      name: { en: "Middle school", pt: "Ensino Fundamental, anos finais" },
    },
    {
      grades: numberedGrades({
        count: 3,
        firstAge: 15,
        keyPrefix: "EM",
        name: { en: "High school, year {n}", pt: "{n}ª série" },
      }),
      key: "medio",
      name: { en: "High school", pt: "Ensino Médio" },
    },
  ],
  subjects: [
    { for: EARLY_CHILDHOOD, key: "self-and-others", name: { pt: "O eu, o outro e o nós" } },
    { for: EARLY_CHILDHOOD, key: "body", name: { pt: "Corpo, gestos e movimentos" } },
    {
      for: EARLY_CHILDHOOD,
      key: "sounds-and-colors",
      name: { pt: "Traços, sons, cores e formas" },
    },
    {
      for: EARLY_CHILDHOOD,
      key: "listening-and-speaking",
      name: { pt: "Escuta, fala, pensamento e imaginação" },
    },
    {
      for: EARLY_CHILDHOOD,
      key: "space-and-time",
      name: { pt: "Espaços, tempos, quantidades, relações e transformações" },
    },
    {
      area: "languages",
      for: [...FUNDAMENTAL, "medio"],
      key: "portuguese",
      name: { en: "Portuguese", pt: "Língua Portuguesa" },
    },
    {
      area: "math",
      for: [...FUNDAMENTAL, "medio"],
      key: "math",
      name: { en: "Mathematics", pt: "Matemática" },
    },
    { area: "nature", for: FUNDAMENTAL, key: "science", name: { en: "Science", pt: "Ciências" } },
    {
      area: "humanities",
      for: [...FUNDAMENTAL, "medio"],
      key: "history",
      name: { en: "History", pt: "História" },
    },
    {
      area: "humanities",
      for: [...FUNDAMENTAL, "medio"],
      key: "geography",
      name: { en: "Geography", pt: "Geografia" },
    },
    {
      area: "languages",
      for: [...FUNDAMENTAL, "medio"],
      key: "art",
      name: { en: "Art", pt: "Arte" },
    },
    {
      area: "languages",
      for: [...FUNDAMENTAL, "medio"],
      key: "physical-education",
      name: { en: "Physical education", pt: "Educação Física" },
    },
    {
      area: "languages",
      for: ["anos-finais", "medio"],
      key: "english",
      name: { en: "English", pt: "Língua Inglesa" },
    },
    {
      area: "religion",
      for: FUNDAMENTAL,
      key: "religion",
      name: { en: "Religious education", pt: "Ensino Religioso" },
    },
    { area: "nature", for: ["medio"], key: "biology", name: { en: "Biology", pt: "Biologia" } },
    { area: "nature", for: ["medio"], key: "physics", name: { en: "Physics", pt: "Física" } },
    { area: "nature", for: ["medio"], key: "chemistry", name: { en: "Chemistry", pt: "Química" } },
    {
      area: "humanities",
      for: ["medio"],
      key: "sociology",
      name: { en: "Sociology", pt: "Sociologia" },
    },
    {
      area: "humanities",
      for: ["medio"],
      key: "philosophy",
      name: { en: "Philosophy", pt: "Filosofia" },
    },
    { key: "computing", name: { en: "Computing", pt: "Computação" } },
  ],
  terms: [
    {
      count: 4,
      key: "bimestre",
      name: { en: "Term {n}", pt: "{n}º bimestre" },
      words: {
        pt: {
          closeTerm: "Fechar o bimestre",
          term: "Bimestre",
          terms: { one: "{count} bimestre", other: "{count} bimestres" },
          thisTerm: "Neste bimestre",
        },
      },
    },
    {
      count: 3,
      key: "trimestre",
      name: { en: "Term {n}", pt: "{n}º trimestre" },
      words: {
        pt: {
          closeTerm: "Fechar o trimestre",
          term: "Trimestre",
          terms: { one: "{count} trimestre", other: "{count} trimestres" },
          thisTerm: "Neste trimestre",
        },
      },
    },
  ],
  timeZone: "America/Sao_Paulo",
  words: { pt: { passMark: "Média para passar" } },
  year: { ends: { day: 17, month: 12 }, starts: { month: 2, nth: 1, weekday: 1 } },
};
