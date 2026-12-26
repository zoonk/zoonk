import { type LawWithoutCourse } from "../../requirement-contract";
import { NR_TECHNICAL_LEAD, NR_TECHNICAL_LEAD_FIRST, NR_TRAINING_STARTS } from "./nr-training";
import { NR_1, NR_12 } from "./texts";

const source = (article: string) => ({ article, text: NR_12.id });
const general = (article: string) => ({ article, text: NR_1.id });

/** The risks and guards of each machine there, taught by somebody qualified for it, which no lesson of ours can be. */
const TAUGHT = [source("12.16.3, d e e, e 12.16.3.1")];

const TEACHER = {
  en: "Qualified instructors, supervised by a licensed professional who answers for the training. In a small company, also one of its own workers trained at an official vocational school",
  pt: "Instrutores qualificados, com supervisão de um profissional legalmente habilitado, que responde pelo treinamento. Em micro e pequenas empresas, também alguém da equipe formado numa escola oficial de educação profissional",
};

export const brMachines: LawWithoutCourse = {
  asks: [
    {
      by: "person",
      from: [...TAUGHT, source("Anexo II, 1, a")],
      id: "risks",
      who: TEACHER,
      words: {
        en: "The risks of each machine and the guard for each one",
        pt: "Os riscos de cada máquina e a proteção contra cada um",
      },
    },
    {
      by: "person",
      from: [...TAUGHT, source("Anexo II, 1, b")],
      id: "guards",
      who: TEACHER,
      words: {
        en: "How the guards work, and why to use them",
        pt: "Como as proteções funcionam e por que usar",
      },
    },
    {
      by: "person",
      from: [...TAUGHT, source("Anexo II, 1, c")],
      id: "removing-guards",
      who: TEACHER,
      words: {
        en: "When a guard can come off, and who may take it off",
        pt: "Quando uma proteção pode ser retirada, e por quem",
      },
    },
    {
      by: "person",
      from: [...TAUGHT, source("Anexo II, 1, d")],
      id: "broken-guard",
      who: TEACHER,
      words: {
        en: "What to do when a guard is damaged",
        pt: "O que fazer quando uma proteção estraga",
      },
    },
    {
      by: "person",
      from: [...TAUGHT, source("Anexo II, 1, e")],
      id: "principles",
      who: TEACHER,
      words: { en: "Using the machine safely", pt: "Usar a máquina com segurança" },
    },
    {
      by: "person",
      from: [...TAUGHT, source("Anexo II, 1, f")],
      id: "other-risks",
      who: TEACHER,
      words: {
        en: "Mechanical, electrical and other risks",
        pt: "Riscos mecânicos, elétricos e outros",
      },
    },
    {
      by: "person",
      from: [...TAUGHT, source("Anexo II, 1, g")],
      id: "method",
      who: TEACHER,
      words: { en: "A safe way of working", pt: "Um jeito seguro de trabalhar" },
    },
    {
      by: "person",
      from: [...TAUGHT, source("Anexo II, 1, h")],
      id: "permit",
      who: TEACHER,
      words: { en: "The work permit", pt: "A permissão de trabalho" },
    },
    {
      by: "person",
      from: [...TAUGHT, source("Anexo II, 1, i")],
      id: "lockout",
      who: TEACHER,
      words: {
        en: "Locking the machine to inspect, clean, oil or repair it",
        pt: "Bloquear a máquina para inspecionar, limpar, lubrificar ou consertar",
      },
    },
    {
      by: "person",
      from: [...TAUGHT, source("Anexo II, 1")],
      id: "practice",
      who: TEACHER,
      words: { en: "Practice on the machine", pt: "Prática na máquina" },
    },
    {
      by: "company",
      from: [source("12.16.4")],
      id: "handout",
      todo: { en: "Hand out the course material", pt: "Entregar o material do curso" },
      words: {
        en: "Course material in words your people understand",
        pt: "Material do curso em palavras que o seu pessoal entende",
      },
    },
    {
      by: "company",
      from: [source("12.16.1 e 12.16.9")],
      id: "authorization",
      todo: {
        en: "Write each person’s permission down",
        pt: "Registrar a autorização de cada pessoa",
      },
      words: {
        en: "Permission to work on the machine, and the job written in the person’s record",
        pt: "Autorização para trabalhar na máquina e a função anotada no registro da pessoa",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "law",
  before: [NR_TECHNICAL_LEAD_FIRST],
  check: [
    {
      from: [source("12.16.5")],
      mark: null,
      words: {
        en: "A test for each person, kept for the labor inspector.",
        pt: "Uma avaliação de cada pessoa, guardada para a fiscalização.",
      },
    },
  ],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ from: [general("1.7.1.2 e 1.7.1.2.2")], kind: "says", months: "companySets" }],
      first: [
        {
          countedFrom: "newRole",
          from: [source("12.16.3, a")],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [source("12.1.1.1, 12.1.4, 12.16.1, 12.16.2 e 12.16.11"), source("Anexo II, 1.1")],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ from: [source("12.16.3, c")], kind: "says", minutes: "companySets" }],
      reaches: [{ does: ["machines"] }],
      starts: [
        {
          from: [source("12.16.8")],
          kind: "says",
          words: {
            en: "When the place, the machine or the way of working changes and brings new risks",
            pt: "Quando o local, a máquina ou o jeito de trabalhar muda e traz novos riscos",
          },
        },
        ...NR_TRAINING_STARTS.slice(1),
      ],
      who: {
        en: "Whoever runs, cleans, repairs or inspects a machine",
        pt: "Quem opera, limpa, conserta ou inspeciona máquinas",
      },
    },
  ],
  id: "br-machines",
  languages: ["pt"],
  name: { en: "Machines", pt: "Máquinas" },
  needs: [
    {
      id: "machines",
      words: {
        en: "Each machine, its guards, and who works on it",
        pt: "Cada máquina, suas proteções e quem trabalha nela",
      },
    },
    NR_TECHNICAL_LEAD,
  ],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [source("Anexo II, 1")],
      kind: "says",
      words: {
        en: "Not all of it. The rule wants practice too, and the risks and guards of each machine you have.",
        pt: "Não inteiro. A norma exige também a prática, e os riscos e as proteções de cada máquina que a empresa tem.",
      },
    },
  ],
  places: [{ country: "BR" }],
  proof: {
    keepFor: [{ kind: "notRead" }],
    keeps: [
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
        kind: "says",
        words: {
          en: "The certificate or the attendance list, the course material, the instructors’ resumes and each person’s test. The labor inspector can ask for all of it. With few exceptions, it’s only good at the company that gave it.",
          pt: "O certificado ou a lista de presença, o material do curso, o currículo dos instrutores e a avaliação de cada pessoa. A fiscalização do trabalho pode pedir tudo isso. Com poucas exceções, só vale na empresa que deu o treinamento.",
        },
      },
      {
        fields: ["attendanceList", "courseMaterial", "instructorResume", "testResult"],
        from: [source("12.16.5 e 12.16.6")],
        kind: "says",
      },
    ],
  },
  subject: "machines",
  texts: [NR_12, NR_1],
  who: {
    from: [source("12.1.1.1, 12.1.4, 12.16.1, 12.16.2 e 12.16.11"), source("Anexo II, 1.1")],
    words: {
      en: "Every company whose people run, clean, repair or inspect machines. Machines moved by hand, home appliances and some portable electric tools are out. Forklifts, other machines that drive themselves and injection molding machines ask for training of their own.",
      pt: "Toda empresa em que alguém opera, limpa, conserta ou inspeciona máquinas. Máquinas movidas à mão, eletrodomésticos e algumas ferramentas elétricas portáteis ficam de fora. Empilhadeiras, outras máquinas autopropelidas e injetoras pedem treinamento próprio.",
    },
  },
};
