import { type Requirement } from "../../requirement-contract";
import { CLT } from "./texts/work-laws";
import { NR_1, NR_28 } from "./texts/work-rules";

const source = (article: string) => ({ article, text: NR_1.id });

/** NR-1, 1.7 and Anexo II: what every training an NR asks for owes when it's taught at a distance. */
export const NR_TRAINING_ASKS = [
  {
    by: "company",
    everyMonths: 24,
    from: [source("Anexo II, 3.1, 3.3 e 4.1")],
    id: "teaching-plan",
    todo: {
      en: "If it’s on a screen, write a plan of the course",
      pt: "Se for a distância, escrever o plano do curso",
    },
    words: {
      en: "When it’s taught on a screen: a written plan of the course, reviewed every 2 years, for the inspector, the union and the CIPA to see",
      pt: "Quando é a distância: um plano escrito do curso, revisto a cada 2 anos, à disposição da fiscalização, do sindicato e da CIPA",
    },
  },
  {
    by: "company",
    from: [source("Anexo II, 4.5")],
    id: "questions",
    keptAs: "part",
    todo: {
      en: "If it’s on a screen, pick who answers questions",
      pt: "Se for a distância, escolher quem responde às dúvidas",
    },
    words: {
      en: "When it’s taught on a screen: somebody who answers questions while the course is open",
      pt: "Quando é a distância: alguém que responda às dúvidas enquanto o curso estiver aberto",
    },
  },
  {
    by: "company",
    from: [source("1.7.2 e Anexo II, 4.3 e 4.4")],
    id: "work-time",
    todo: { en: "Give paid time and a calm place", pt: "Dar tempo pago e um lugar tranquilo" },
    words: {
      en: "The training counts as working time. On a screen, it also needs a calm place just for it",
      pt: "O treinamento conta como hora de trabalho. A distância, precisa também de um lugar tranquilo só para ele",
    },
  },
  {
    by: "company",
    from: [source("Anexo II, 2.2")],
    id: "contract",
    todo: {
      en: "If you buy it on a screen, put these rules in the contract",
      pt: "Se contratar a distância, pôr estas regras no contrato",
    },
    words: {
      en: "When another company teaches it on a screen: a contract that binds it to these rules",
      pt: "Quando outra empresa dá o curso a distância: um contrato que obrigue essa empresa a seguir estas regras",
    },
  },
] satisfies Requirement["asks"];

/** NR-1, 1.7.2: a course on somebody's day off is work too. */
export const NR_PAID_TIME = {
  by: "company",
  from: [source("1.7.2")],
  id: "paid-time",
  todo: {
    en: "Count the training as working time",
    pt: "Contar o treinamento como hora de trabalho",
  },
  words: {
    en: "The training counts as working time",
    pt: "O treinamento conta como hora de trabalho",
  },
} satisfies Requirement["asks"][number];

export const NR_TRAINING_TEST = {
  from: [source("Anexo II, 4.6 a 4.6.3")],
  mark: null,
  words: {
    en: "On a screen, a test on real situations of the job, with the person’s own password or signed on paper. The result is satisfactory or not.",
    pt: "A distância, uma prova com situações reais do trabalho, com a senha da própria pessoa ou assinada no papel. O resultado é satisfatório ou insatisfatório.",
  },
} satisfies Requirement["check"][number];

/** NR-1, 1.7.1.1: whoever answers for a training signs its certificate, however it's taught. */
export const NR_TECHNICAL_LEAD = {
  id: "technicalLead",
  words: {
    en: "Who answers for the training and signs the certificate",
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
    words: {
      en: "When the work changes in a way that changes its risks",
      pt: "Quando o trabalho muda e os riscos mudam junto",
    },
  },
  {
    from: [source("1.7.1.2.3, b")],
    kind: "says",
    words: {
      en: "After a serious or fatal accident that shows it’s needed",
      pt: "Depois de um acidente grave ou fatal que mostre essa necessidade",
    },
  },
  {
    from: [source("1.7.1.2.3, c")],
    kind: "says",
    words: {
      en: "When somebody comes back after more than 180 days away",
      pt: "Quando alguém volta depois de mais de 180 dias de afastamento",
    },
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
    en: "A certificate for the person and a copy for the company, with name and signature, content, hours, date, place, who taught it and why they could, and the signature of who answers for the training. Note it in the person’s employee file too.",
    pt: "Um certificado para a pessoa e uma cópia para a empresa, com nome e assinatura, conteúdo, carga horária, data, local, instrutores e a qualificação deles, e a assinatura do responsável técnico. Anote também na ficha da pessoa.",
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
      en: "A labor inspector can fine the company. The fine depends on what’s missing and on how many people it employs.",
      pt: "A fiscalização do trabalho pode multar a empresa. O valor depende do que falta e de quantas pessoas ela emprega.",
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
        en: "Records of who opened the course on a screen, and when",
        pt: "Os registros de quem abriu o curso na tela, e quando",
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
        en: "When it was on a screen, the test result too, and who opened the course and when.",
        pt: "Se foi a distância, também o resultado da prova, e quem abriu o curso e quando.",
      },
    },
  ],
} satisfies Requirement["proof"];
