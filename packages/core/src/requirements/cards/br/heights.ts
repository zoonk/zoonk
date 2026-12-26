import { type LawWithoutCourse } from "../../requirement-contract";
import { silent } from "../unsaid";
import {
  NR_CERTIFICATE,
  NR_COST,
  NR_COST_TEXTS,
  NR_PAID_TIME,
  NR_TECHNICAL_LEAD,
  NR_TECHNICAL_LEAD_FIRST,
  NR_TRAINING_STARTS,
} from "./nr-training";
import { NR_35, ORDINANCE_1259 } from "./texts/risky-work";
import { NR_1 } from "./texts/work-rules";

const source = (article: string) => ({ article, text: NR_35.id });

const TEACHER = {
  en: "An instructor who can show they know the subject, with somebody qualified or licensed in work safety answering for the training",
  pt: "Instrutor com proficiência comprovada no assunto, com alguém qualificado ou habilitado em segurança do trabalho respondendo pelo treinamento",
};

export const brHeights: LawWithoutCourse = {
  asks: [
    {
      by: "person",
      from: [source("35.4.2.1, a a c e f")],
      id: "risks",
      who: TEACHER,
      words: {
        en: "The rules, the risks of working up high, when the work can’t go ahead and the accidents that happen most",
        pt: "As normas, os riscos do trabalho em altura, o que impede o trabalho e os acidentes mais comuns",
      },
    },
    {
      by: "person",
      from: [source("35.4.2.1, d e e")],
      id: "equipment",
      who: TEACHER,
      words: {
        en: "Protection for everybody and for each person: choosing, checking and keeping it",
        pt: "Proteção coletiva e individual: escolher, inspecionar e conservar",
      },
    },
    {
      by: "person",
      from: [source("35.4.2.1, g")],
      id: "emergency",
      who: TEACHER,
      words: {
        en: "What to do in an emergency, with the basics of rescue and first aid",
        pt: "O que fazer numa emergência, com noções de resgate e de primeiros socorros",
      },
    },
    {
      by: "company",
      from: [source("35.4.1 a 35.4.1.3.1")],
      id: "authorization",
      todo: { en: "File each person’s authorization", pt: "Guardar a autorização de cada pessoa" },
      words: {
        en: "An authorization for each person, in their employee file",
        pt: "Uma autorização para cada pessoa, nos documentos funcionais dela",
      },
    },
    {
      by: "company",
      from: [source("35.4.4 e 35.4.4.1")],
      id: "health",
      todo: {
        en: "Get each person’s health check",
        pt: "Fazer a avaliação de saúde de cada pessoa",
      },
      words: {
        en: "A health check whose certificate (ASO) says the person may work up high",
        pt: "Avaliação de saúde, com a aptidão para trabalhar em altura escrita no ASO",
      },
    },
    NR_PAID_TIME,
  ],
  asksMore: { kind: "notRead" },
  basis: "law",
  before: [NR_TECHNICAL_LEAD_FIRST],
  changes: [
    {
      from: [
        { article: "art. 8º", text: ORDINANCE_1259.id },
        source("35.4.5"),
        source("publicação"),
      ],
      inLessons: false,
      means: {
        en: "Whoever took the first NR-35 training on a screen has to take it again in person, or make up the missing hours, until this day.",
        pt: "Quem fez o treinamento inicial da NR-35 a distância precisa refazer presencialmente, ou completar as horas que faltam, até este dia.",
      },
      since: "2027-07-16",
      words: {
        en: "July 16, 2027: last day to take NR-35 again in person",
        pt: "16 de julho de 2027: último dia para refazer a NR-35 presencialmente",
      },
    },
  ],
  check: [
    {
      from: [source("35.4.2")],
      mark: null,
      words: {
        en: "The person has to pass, in theory and practice, before working up high.",
        pt: "A pessoa precisa ser aprovada, na teoria e na prática, antes de trabalhar em altura.",
      },
    },
  ],
  cost: NR_COST,
  groups: [
    {
      again: [{ from: [source("35.4.2.2")], kind: "says", months: 24 }],
      first: [
        { countedFrom: "newRole", from: [source("35.4.2.1")], kind: "says", limits: [{ days: 0 }] },
      ],
      from: [source("35.2.1 e 35.4.1")],
      holds: [silent(NR_35, NR_1)],
      id: "height-worker",
      lasts: [{ from: [source("35.4.2.1 e 35.4.2.2")], kind: "says", minutes: 480 }],
      reaches: [{ does: ["heightsOver2Meters"] }],
      starts: NR_TRAINING_STARTS,
      who: {
        en: "Whoever works more than 2 meters above the level below and could fall",
        pt: "Quem trabalha a mais de 2 metros do nível inferior, com risco de queda",
      },
    },
  ],
  id: "br-heights",
  languages: ["pt"],
  name: { en: "NR-35: Working at height", pt: "NR-35: Trabalho em altura" },
  needs: [NR_TECHNICAL_LEAD],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [source("35.4.5")],
      kind: "says",
      words: {
        en: "No. The rule wants all of it in person.",
        pt: "Não. A norma exige que ele seja todo presencial.",
      },
    },
  ],
  places: [{ country: "BR" }],
  proof: {
    keepFor: [
      {
        after: "training",
        from: [source("35.3.1, j")],
        kind: "says",
        words: {
          en: "The papers this rule asks for: training, authorization and risk analysis",
          pt: "Os documentos desta norma: treinamento, autorização e análise de risco",
        },
        years: 5,
      },
    ],
    keeps: [NR_CERTIFICATE],
  },
  subject: "heights",
  texts: [NR_35, NR_1, ORDINANCE_1259, ...NR_COST_TEXTS],
  who: {
    from: [source("35.2.1 e 35.4.1")],
    words: {
      en: "Every company where somebody works more than 2 meters above the level below and could fall.",
      pt: "Toda empresa em que alguém trabalha a mais de 2 metros do nível inferior, com risco de queda.",
    },
  },
};
