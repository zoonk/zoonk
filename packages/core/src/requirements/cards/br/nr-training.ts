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
    todo: { en: "Write a plan of the course", pt: "Escrever o plano do curso" },
    words: {
      en: "A written plan of the course, reviewed every 2 years, for the inspector, the union and the CIPA to see",
      pt: "Um plano escrito do curso, revisto a cada 2 anos, à disposição da fiscalização, do sindicato e da CIPA",
    },
  },
  {
    by: "company",
    from: [source("Anexo II, 4.5")],
    id: "questions",
    keptAs: "part",
    todo: { en: "Pick who answers questions", pt: "Escolher quem responde às dúvidas" },
    words: {
      en: "Somebody who answers questions while the course is open",
      pt: "Alguém que responda às dúvidas enquanto o curso estiver aberto",
    },
  },
  {
    by: "company",
    from: [source("1.7.2 e Anexo II, 4.3 e 4.4")],
    id: "work-time",
    todo: { en: "Give paid time and a calm place", pt: "Dar tempo pago e um lugar tranquilo" },
    words: {
      en: "Paid time and a calm place just for the course",
      pt: "Tempo pago e um lugar tranquilo só para o curso",
    },
  },
  {
    by: "company",
    from: [source("Anexo II, 2.2")],
    id: "contract",
    todo: {
      en: "Sign a contract with whoever supplies it",
      pt: "Assinar um contrato com quem fornece o curso",
    },
    words: {
      en: "A contract that binds whoever supplies the course to these rules",
      pt: "Um contrato que obrigue quem fornece o curso a seguir estas regras",
    },
  },
] satisfies Requirement["asks"];

export const NR_TRAINING_TEST = {
  from: [source("Anexo II, 4.6 a 4.6.3")],
  mark: null,
  words: {
    en: "A test on real situations of the job, taken with the person’s own password. The result is satisfactory or not.",
    pt: "Um teste com situações reais do trabalho, feito com a senha da própria pessoa. O resultado é satisfatório ou insatisfatório.",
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
      en: "After a serious accident that shows it’s needed",
      pt: "Depois de um acidente grave que mostre essa necessidade",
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
        en: "The test result, and who opened the course and when.",
        pt: "O resultado do teste, e quem abriu o curso e quando.",
      },
    },
  ],
} satisfies Requirement["proof"];
