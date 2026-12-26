import { type LawWithoutCourse } from "../../requirement-contract";
import { silent } from "../unsaid";
import {
  NR_CERTIFICATE,
  NR_COST,
  NR_COST_TEXTS,
  NR_TECHNICAL_LEAD,
  NR_TECHNICAL_LEAD_FIRST,
  NR_TRAINING_STARTS,
} from "./nr-training";
import { NR_18 } from "./texts/risky-work";
import { NR_1 } from "./texts/work-rules";

const COURSE_MINUTES = 240;

const source = (article: string) => ({ article, text: NR_18.id });
const general = (article: string) => ({ article, text: NR_1.id });

const CONTENT = [source("18.14.3 e Anexo I, 2.1, a")];

const TEACHER = {
  en: "A qualified instructor, with somebody who answers for the training",
  pt: "Instrutor qualificado, com um responsável técnico pelo treinamento",
};

export const brConstruction: LawWithoutCourse = {
  asks: [
    {
      by: "person",
      from: CONTENT,
      id: "site",
      who: TEACHER,
      words: {
        en: "What the site is like, and the risks of each job there",
        pt: "Como é o canteiro, e os riscos de cada atividade",
      },
    },
    {
      by: "person",
      from: CONTENT,
      id: "protection",
      who: TEACHER,
      words: {
        en: "The protection the site has for everybody, and how to use your own",
        pt: "A proteção coletiva que existe no canteiro, e como usar o seu EPI",
      },
    },
    {
      by: "person",
      from: CONTENT,
      id: "plan",
      who: TEACHER,
      words: { en: "The site’s plan against risks (PGR)", pt: "O PGR do canteiro" },
    },
    {
      by: "person",
      from: [source("Anexo I, Quadro 1, demais funções")],
      id: "own-job",
      who: TEACHER,
      words: {
        en: "Training of their own for whoever runs a crane, a lift or a platform, or works in a hanging chair",
        pt: "Treinamento próprio para quem opera grua, guindaste, elevador ou plataforma, ou usa cadeira suspensa",
      },
    },
    {
      by: "company",
      from: [source("18.14.4")],
      id: "place",
      todo: { en: "Set up a clean place to teach in", pt: "Preparar um lugar limpo para ensinar" },
      words: {
        en: "A clean place with basic comfort to teach in",
        pt: "Um lugar limpo e com o mínimo de conforto para o treinamento",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "law",
  before: [NR_TECHNICAL_LEAD_FIRST],
  check: [
    {
      from: [source("18.14.5")],
      mark: null,
      words: {
        en: "A test of what the person learned, from the second time on.",
        pt: "Uma avaliação do que a pessoa aprendeu, da segunda vez em diante.",
      },
    },
  ],
  cost: NR_COST,
  groups: [
    {
      again: [{ from: [source("Anexo I, Quadro 1")], kind: "says", months: 24 }],
      first: [
        {
          countedFrom: "newRole",
          from: [source("18.2.1 e 18.14.1"), general("1.7.1.2.1")],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [source("18.2.1 e 18.14.1")],
      holds: [silent(NR_18, NR_1)],
      id: "construction-worker",
      lasts: [{ from: [source("Anexo I, Quadro 1")], kind: "says", minutes: COURSE_MINUTES }],
      reaches: [{ does: ["buildingWork"] }],
      starts: NR_TRAINING_STARTS,
      who: {
        en: "Whoever builds, repairs, paints, maintains or cleans buildings",
        pt: "Quem constrói, reforma, pinta, faz manutenção ou limpeza de prédios",
      },
    },
  ],
  id: "br-construction",
  languages: ["pt"],
  name: { en: "NR-18: Basic safety in construction", pt: "NR-18: Segurança básica na construção" },
  needs: [NR_TECHNICAL_LEAD],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [source("18.14.3")],
      kind: "says",
      words: {
        en: "No. The rule wants the basic training in person.",
        pt: "Não. A norma exige que o treinamento básico seja presencial.",
      },
    },
  ],
  places: [{ country: "BR" }],
  proof: {
    keepFor: [silent(NR_18, NR_1)],
    keeps: [
      NR_CERTIFICATE,
      {
        fields: ["testResult"],
        from: [source("18.14.5")],
        kind: "says",
        words: {
          en: "From the second time on, the test result too.",
          pt: "Da segunda vez em diante, também o resultado da avaliação.",
        },
      },
    ],
  },
  subject: "construction",
  texts: [NR_18, NR_1, ...NR_COST_TEXTS],
  who: {
    from: [source("18.2.1 e 18.14.1")],
    words: {
      en: "Construction companies, and whoever demolishes, repairs, paints, cleans or maintains buildings in general. The rule doesn’t say whether everyday cleaning inside an office counts: ask whoever does your safety plan (PGR).",
      pt: "Empresas de construção, e quem faz demolição, reparo, pintura, limpeza ou manutenção de edifícios em geral. A norma não diz se a limpeza do dia a dia dentro de um escritório entra: pergunte a quem faz o seu PGR.",
    },
  },
};
