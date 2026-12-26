import { type LawWithoutCourse } from "../../requirement-contract";
import { silent } from "../unsaid";
import {
  NR_COST,
  NR_COST_TEXTS,
  NR_PAID_TIME,
  NR_TECHNICAL_LEAD,
  NR_TECHNICAL_LEAD_FIRST,
  NR_TRAINING_PROOF,
  NR_TRAINING_STARTS,
} from "./nr-training";
import { NR_11, NR_12 } from "./texts/risky-work";
import { NR_1 } from "./texts/work-rules";

const source = (article: string) => ({ article, text: NR_11.id });
const machines = (article: string) => ({ article, text: NR_12.id });
const general = (article: string) => ({ article, text: NR_1.id });

const CONTENT = [machines("Anexo II, 1.1")];

const TEACHER = {
  en: "A qualified instructor, supervised by a licensed professional who answers for the training",
  pt: "Instrutor qualificado, supervisionado por um profissional habilitado que responde pelo treinamento",
};

export const brForklifts: LawWithoutCourse = {
  asks: [
    {
      by: "person",
      from: CONTENT,
      id: "rules-and-risks",
      who: TEACHER,
      words: {
        en: "Traffic and safety rules, the accidents and illnesses the machine can cause, and how to protect everybody",
        pt: "Noções das leis de trânsito e de segurança, os acidentes e doenças que a máquina pode causar, e como proteger todo mundo",
      },
    },
    {
      by: "person",
      from: [source("11.1.5"), ...CONTENT, machines("Anexo II, 1.1 e 1.1.1")],
      id: "driving",
      who: TEACHER,
      words: {
        en: "Driving, adjusting and checking the machine safely, with practice that’s supervised and written down",
        pt: "Operar, regular e inspecionar a máquina com segurança, com prática supervisionada e registrada",
      },
    },
    {
      by: "person",
      from: CONTENT,
      id: "emergency",
      who: TEACHER,
      words: {
        en: "Signs, emergencies and the basics of first aid",
        pt: "Sinalização, emergências e noções de primeiros socorros",
      },
    },
    {
      by: "company",
      from: [source("11.1.6 e 11.1.6.1"), machines("12.16.10")],
      id: "badge",
      todo: { en: "Give each driver a badge", pt: "Dar um cartão a cada operador" },
      words: {
        en: "A badge with name, job and photo, renewed every year after a health exam",
        pt: "Um cartão com nome, função e foto, renovado todo ano depois de um exame médico",
      },
    },
    NR_PAID_TIME,
  ],
  asksMore: { kind: "notRead" },
  basis: "law",
  before: [NR_TECHNICAL_LEAD_FIRST],
  check: [],
  cost: NR_COST,
  groups: [
    {
      again: [{ from: [general("1.7.1.2 e 1.7.1.2.2")], kind: "says", months: "companySets" }],
      first: [
        {
          countedFrom: "newRole",
          from: [machines("12.16.3, a")],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [source("11.1.5 e 11.1.6"), machines("12.16.1 e 12.16.2")],
      holds: [silent(NR_11, NR_12, NR_1)],
      id: "forklift-driver",
      lasts: [{ from: [machines("12.16.3, c")], kind: "says", minutes: "companySets" }],
      reaches: [{ does: ["forklifts"] }],
      starts: [
        {
          from: [machines("12.16.8")],
          kind: "says",
          words: {
            en: "When the place, the machine or the way of working changes and brings new risks",
            pt: "Quando o local, a máquina ou o jeito de trabalhar muda e traz novos riscos",
          },
        },
        ...NR_TRAINING_STARTS.slice(1),
      ],
      who: { en: "Whoever drives one", pt: "Quem opera uma" },
    },
  ],
  id: "br-forklifts",
  languages: ["pt"],
  name: { en: "NR-11: Forklifts", pt: "NR-11: Empilhadeiras" },
  needs: [NR_TECHNICAL_LEAD],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [machines("Anexo II, 1.1 e 1.1.1")],
      kind: "says",
      words: {
        en: "Not all of it. The rule wants supervised practice, which can be on the machine the person will drive.",
        pt: "Não inteiro. A norma exige prática supervisionada, que pode ser na própria máquina que a pessoa vai operar.",
      },
    },
  ],
  places: [{ country: "BR" }],
  proof: {
    keepFor: NR_TRAINING_PROOF.keepFor,
    keeps: [
      ...NR_TRAINING_PROOF.keeps,
      {
        fields: ["courseMaterial", "instructorResume", "testResult"],
        from: [machines("12.16.5")],
        kind: "says",
        words: {
          en: "The course material, the instructors’ resumes and each person’s test too. The labor inspector can ask for them.",
          pt: "Também o material do curso, o currículo dos instrutores e a avaliação de cada pessoa. A fiscalização pode pedir.",
        },
      },
    ],
  },
  subject: "forklifts",
  texts: [NR_11, NR_12, NR_1, ...NR_COST_TEXTS],
  who: {
    from: [source("11.1.5 e 11.1.6"), machines("12.16.1 e 12.16.2")],
    words: {
      en: "Every company where somebody drives a forklift or another machine that moves goods by itself.",
      pt: "Toda empresa em que alguém opera empilhadeira ou outro equipamento de transporte com motor próprio.",
    },
  },
};
