import { type InPersonRequirement } from "../../requirement-contract";
import { NR_TECHNICAL_LEAD, NR_TRAINING_ON_CHANGE } from "./nr-training";
import { NR_1, NR_11, NR_12 } from "./texts";

const source = (article: string) => ({ article, text: NR_11.id });
const machines = (article: string) => ({ article, text: NR_12.id });
const general = (article: string) => ({ article, text: NR_1.id });

const CONTENT = [machines("Anexo II, 1.1")];

const TEACHER = {
  en: "A qualified instructor, supervised by a licensed professional who answers for the training",
  pt: "Instrutor qualificado, supervisionado por um profissional habilitado que responde pelo treinamento",
};

export const brForklifts: InPersonRequirement = {
  asks: [
    {
      by: "person",
      from: CONTENT,
      id: "rules-and-risks",
      who: TEACHER,
      words: {
        en: "Traffic and safety rules, and the accidents the machine can cause",
        pt: "Noções das leis de trânsito e de segurança, e os acidentes que a máquina pode causar",
      },
    },
    {
      by: "person",
      from: [source("11.1.5"), ...CONTENT],
      id: "driving",
      who: TEACHER,
      words: {
        en: "Driving and checking the machine safely, with supervised practice on it",
        pt: "Operar e inspecionar a máquina com segurança, com prática supervisionada",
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
  ],
  basis: "law",
  check: [],
  id: "br-forklifts",
  languages: ["pt"],
  name: { en: "Forklifts", pt: "Empilhadeiras" },
  needs: [NR_TECHNICAL_LEAD],
  notice: [],
  offeredIn: [],
  online: {
    from: [machines("Anexo II, 1.1 e 1.1.1")],
    words: {
      en: "Not all of it. The rule wants supervised practice, which can be on the machine the person will drive.",
      pt: "Não inteiro. A norma exige prática supervisionada, que pode ser na própria máquina que a pessoa vai operar.",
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
      {
        fields: ["attendanceList", "courseMaterial", "instructorResume", "testResult"],
        from: [machines("12.16.5")],
      },
    ],
    words: {
      en: "The certificate or the attendance list, the course material, the instructors’ resumes and each person’s test. The labor inspector can ask for all of it.",
      pt: "O certificado ou a lista de presença, o material do curso, o currículo dos instrutores e a avaliação de cada pessoa. A fiscalização pode pedir tudo isso.",
    },
  },
  subject: "forklifts",
  texts: [NR_11, NR_12, NR_1],
  time: {
    minimum: [{ from: [machines("12.16.3, c")], minutes: "companySets" }],
    words: {
      en: "The company sets the hours, enough to do the job safely, inside working time.",
      pt: "A empresa define as horas, o bastante para trabalhar com segurança, dentro da jornada.",
    },
  },
  when: {
    again: [{ from: [general("1.7.1.2 e 1.7.1.2.2")], months: "companySets" }],
    first: [{ countedFrom: "newRole", days: 0, from: [machines("12.16.3, a")] }],
    onChange: NR_TRAINING_ON_CHANGE,
    words: {
      en: "Before driving one. The company sets how often the training repeats. The badge is renewed every year.",
      pt: "Antes de operar. A empresa define de quanto em quanto tempo o treinamento se repete. O cartão é renovado todo ano.",
    },
  },
  who: {
    conditions: [{ roles: ["forkliftDriver"], work: ["forklifts"] }],
    from: [source("11.1.5 e 11.1.6"), machines("12.16.1 e 12.16.2")],
    people: { en: "Whoever drives one", pt: "Quem opera uma" },
    words: {
      en: "Every company where somebody drives a forklift or another machine that moves goods by itself.",
      pt: "Toda empresa em que alguém opera empilhadeira ou outro equipamento de transporte com motor próprio.",
    },
  },
};
