import { type Requirement } from "../../requirement-contract";
import { CLT } from "./texts/work-laws";
import { NR_1, NR_28 } from "./texts/work-rules";

const source = (article: string) => ({ article, text: NR_1.id });

/** NR-1, 1.7.2: a course on somebody's day off is work too. */
export const NR_PAID_TIME = {
  by: "company",
  from: [source("1.7.2")],
  id: "paid-time",
  todo: {
    en: "Count the training as working time",
    pt: "Contar o treinamento como hora de trabalho",
  },
  words: { en: "Training is working time", pt: "Treinamento é hora de trabalho" },
} satisfies Requirement["asks"][number];

/** NR-1, 1.7 and Anexo II: what a training an NR asks for owes, and what it owes besides at a distance. */
export const NR_TRAINING_ASKS = [
  NR_PAID_TIME,
  {
    by: "company",
    everyMonths: 24,
    from: [
      source("Anexo II, 3.1, 3.3 e 4.1"),
      source("Anexo II, 4.5"),
      source("1.7.2 e Anexo II, 4.3 e 4.4"),
      source("Anexo II, 2.2"),
    ],
    id: "distance",
    todo: { en: "If it’s on a screen, write its plan", pt: "Se for a distância, escrever o plano" },
    words: {
      en: "On a screen: a written plan reviewed every 2 years, somebody who answers questions, a quiet place, and these rules in any contract",
      pt: "A distância: um plano escrito e revisto a cada 2 anos, alguém que responda às dúvidas, um lugar tranquilo e estas regras no contrato, se houver",
    },
  },
] satisfies Requirement["asks"];

export const NR_TRAINING_TEST = {
  from: [source("Anexo II, 4.6 a 4.6.3")],
  mark: null,
  words: {
    en: "On a screen, a test on real situations of the job",
    pt: "A distância, uma prova com situações reais do trabalho",
  },
} satisfies Requirement["check"][number];

/** NR-1, 1.7.1.1: whoever answers for a training signs its certificate, however it's taught. */
export const NR_TECHNICAL_LEAD = {
  id: "technicalLead",
  words: {
    en: "Who answers for it and signs the certificate",
    pt: "Quem responde pelo treinamento e assina o certificado",
  },
} satisfies Requirement["needs"][number];

export const NR_TECHNICAL_LEAD_FIRST = {
  from: [source("1.7.1.1")],
  kind: "says",
  need: "technicalLead",
  words: NR_TECHNICAL_LEAD.words,
} satisfies Requirement["before"][number];

export const NR_TRAINING_NEEDS = [
  NR_TECHNICAL_LEAD,
  {
    id: "questionsContact",
    words: { en: "Who answers questions", pt: "Quem responde às dúvidas" },
  },
] satisfies Requirement["needs"];

export const NR_TRAINING_STARTS = [
  {
    from: [source("1.7.1.2.3, a")],
    kind: "says",
    words: { en: "When its risks change", pt: "Quando os riscos do trabalho mudam" },
  },
  {
    from: [source("1.7.1.2.3, b")],
    kind: "says",
    words: {
      en: "After a serious or fatal accident, if needed",
      pt: "Depois de um acidente grave ou fatal, se for preciso",
    },
  },
  {
    from: [source("1.7.1.2.3, c")],
    kind: "says",
    words: { en: "After more than 180 days away", pt: "Depois de mais de 180 dias de afastamento" },
  },
] satisfies Requirement["groups"][number]["starts"];

/** Every training an NR asks for ends in this one, whoever teaches it. */
export const NR_CERTIFICATE = {
  fields: [
    "personName",
    "personSignature",
    "content",
    "hours",
    "date",
    "place",
    "instructors",
    "instructorQualifications",
    "technicalLeadSignature",
  ],
  from: [source("1.7.1.1"), source("1.7.3 e 1.7.4")],
  kind: "says",
  words: {
    en: "A certificate with the content, hours, date, place, teachers and their qualifications, signed by the person and by whoever answers for it. Keep a copy, and note it in their file.",
    pt: "Um certificado com conteúdo, carga horária, data, local, instrutores e a qualificação deles, assinado pela pessoa e pelo responsável técnico. Guarde uma cópia e anote na ficha da pessoa.",
  },
} satisfies Requirement["proof"]["keeps"][number];

export const NR_COST = [
  {
    from: [
      source("1.9.1"),
      { article: "28.3.1 e Anexo I", text: NR_28.id },
      { article: "art. 201", text: CLT.id },
    ],
    kind: "says",
    words: {
      en: "A labor inspector can fine the company.",
      pt: "A fiscalização do trabalho pode multar a empresa.",
    },
  },
] satisfies Requirement["cost"];

/** Each card that takes these names them among its texts. */
export const NR_COST_TEXTS = [NR_28, CLT];

/** The proof of a training on a screen. The certificate itself is kept for as long as nobody says. */
export const NR_TRAINING_PROOF = {
  keepFor: [
    {
      after: "expiry",
      from: [source("Anexo II, 4.7.1")],
      kind: "says",
      words: {
        en: "The log of who opened it on a screen",
        pt: "O registro de quem abriu o curso na tela",
      },
      years: 2,
    },
    { kind: "silent", read: [NR_1.id] },
  ],
  keeps: [
    NR_CERTIFICATE,
    { fields: ["reusedTraining"], from: [source("1.7.6.1 e 1.7.8")], kind: "says" },
    {
      fields: ["testResult", "accessLog"],
      from: [source("Anexo II, 4.7")],
      kind: "says",
      words: {
        en: "On a screen, also the test result and who opened it, when.",
        pt: "Se foi a distância, também o resultado da prova e quem abriu o curso, e quando.",
      },
    },
  ],
} satisfies Requirement["proof"];

/** For a law we have no course for: its log alone says what a lesson on a screen owes. */
export const NR_OTHERS_PROOF = {
  keepFor: NR_TRAINING_PROOF.keepFor,
  keeps: [NR_CERTIFICATE],
} satisfies Requirement["proof"];
