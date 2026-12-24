import { type InPersonRequirement } from "../../requirement-contract";
import { NR_TECHNICAL_LEAD, NR_TRAINING_ON_CHANGE } from "./nr-training";
import { NR_1, NR_18 } from "./texts";

const source = (article: string) => ({ article, text: NR_18.id });
const general = (article: string) => ({ article, text: NR_1.id });

const CONTENT = [source("18.14.3 e Anexo I, 2.1, a")];

const TEACHER = {
  en: "A qualified instructor, with somebody who answers for the training",
  pt: "Instrutor qualificado, com alguém que responda pelo treinamento",
};

export const brConstruction: InPersonRequirement = {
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
  basis: "law",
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
  id: "br-construction",
  languages: ["pt"],
  name: { en: "Basic safety in construction", pt: "Segurança básica na construção" },
  needs: [NR_TECHNICAL_LEAD],
  notice: [],
  offeredIn: [],
  online: {
    from: [source("18.14.3")],
    words: {
      en: "No. The rule wants the basic training in person.",
      pt: "Não. A norma exige que o treinamento básico seja presencial.",
    },
  },
  places: [{ country: "BR" }],
  proof: {
    keep: [],
    shows: [
      {
        fields: [
          "personName",
          "personSignature",
          "content",
          "hours",
          "date",
          "place",
          "instructors",
          "technicalLeadSignature",
        ],
        from: [general("1.7.1.1")],
      },
      { fields: ["testResult"], from: [source("18.14.5")] },
    ],
    words: {
      en: "A certificate with name and signature, content, hours, date, place, instructors, and the signature of who answers for the training. From the second time on, the test result too.",
      pt: "Um certificado com nome e assinatura, conteúdo, horas, data, local, instrutores e a assinatura de quem responde pelo treinamento. Da segunda vez em diante, também o resultado da avaliação.",
    },
  },
  subject: "construction",
  texts: [NR_18, NR_1],
  time: {
    minimum: [{ from: [source("Anexo I, Quadro 1")], minutes: 240 }],
    words: { en: "4 hours each time.", pt: "4 horas de cada vez." },
  },
  when: {
    again: [{ from: [source("Anexo I, Quadro 1")], months: 24 }],
    first: [{ countedFrom: "firstDay", days: 0, from: [general("1.7.1.2.1")] }],
    onChange: NR_TRAINING_ON_CHANGE,
    words: {
      en: "Before starting work, and every 2 years.",
      pt: "Antes de começar a trabalhar, e a cada 2 anos.",
    },
  },
  who: {
    conditions: [{ roles: ["constructionWorker"], work: ["construction"] }],
    from: [source("18.2.1 e 18.14.1")],
    people: { en: "Whoever works on a building site", pt: "Quem trabalha em obras" },
    words: {
      en: "Construction companies, and whoever demolishes, repairs, paints, cleans or maintains buildings. Cranes, site elevators and some other jobs ask for training of their own.",
      pt: "Empresas de construção, e quem faz demolição, reparo, pintura, limpeza ou manutenção de edifícios. Gruas, elevadores de obra e algumas outras funções pedem treinamento próprio.",
    },
  },
};
