import { type Requirement } from "../../requirement-contract";
import {
  NR_TRAINING_ASKS,
  NR_TRAINING_NEEDS,
  NR_TRAINING_ON_CHANGE,
  NR_TRAINING_PROOF,
  NR_TRAINING_TEST,
} from "./nr-training";
import { NR_1, NR_12 } from "./texts";

const source = (article: string) => ({ article, text: NR_12.id });
const general = (article: string) => ({ article, text: NR_1.id });

export const brMachines: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [source("Anexo II, 1, a")],
      id: "risks",
      words: {
        en: "The risks of each machine and the guard for each one",
        pt: "Os riscos de cada máquina e a proteção contra cada um",
      },
    },
    {
      by: "lesson",
      from: [source("Anexo II, 1, b")],
      id: "guards",
      words: {
        en: "How the guards work, and why to use them",
        pt: "Como as proteções funcionam e por que usar",
      },
    },
    {
      by: "lesson",
      from: [source("Anexo II, 1, c")],
      id: "removing-guards",
      words: {
        en: "When a guard can come off, and who may take it off",
        pt: "Quando uma proteção pode ser retirada, e por quem",
      },
    },
    {
      by: "lesson",
      from: [source("Anexo II, 1, d")],
      id: "broken-guard",
      words: {
        en: "What to do when a guard is damaged",
        pt: "O que fazer quando uma proteção estraga",
      },
    },
    {
      by: "lesson",
      from: [source("Anexo II, 1, e")],
      id: "principles",
      words: { en: "Using the machine safely", pt: "Usar a máquina com segurança" },
    },
    {
      by: "lesson",
      from: [source("Anexo II, 1, f")],
      id: "other-risks",
      words: {
        en: "Mechanical, electrical and other risks",
        pt: "Riscos mecânicos, elétricos e outros",
      },
    },
    {
      by: "lesson",
      from: [source("Anexo II, 1, g")],
      id: "method",
      words: { en: "A safe way of working", pt: "Um jeito seguro de trabalhar" },
    },
    {
      by: "lesson",
      from: [source("Anexo II, 1, h")],
      id: "permit",
      words: { en: "The work permit", pt: "A permissão de trabalho" },
    },
    {
      by: "lesson",
      from: [source("Anexo II, 1, i")],
      id: "lockout",
      words: {
        en: "Locking the machine to inspect, clean, oil or repair it",
        pt: "Bloquear a máquina para inspecionar, limpar, lubrificar ou consertar",
      },
    },
    {
      by: "person",
      from: [source("12.16.3, e, e Anexo II, 1"), general("1.7.9.1")],
      id: "practice",
      who: {
        en: "Qualified instructors, supervised by a licensed professional who answers for the training. In a small company, also one of its own workers trained at an official vocational school",
        pt: "Instrutores qualificados, com supervisão de um profissional legalmente habilitado, que responde pelo treinamento. Em micro e pequenas empresas, também alguém da equipe formado numa escola oficial de educação profissional",
      },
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
    ...NR_TRAINING_ASKS,
  ],
  basis: "law",
  check: [{ ...NR_TRAINING_TEST, from: [source("12.16.5"), general("Anexo II, 4.6 a 4.6.3")] }],
  id: "br-machines",
  languages: ["pt"],
  lessons: [
    {
      covers: ["risks", "other-risks"],
      title: { en: "What a machine can do to you", pt: "O que uma máquina pode fazer com você" },
    },
    { covers: ["guards"], title: { en: "How the guards work", pt: "Como as proteções funcionam" } },
    {
      covers: ["removing-guards", "broken-guard"],
      title: { en: "When a guard fails or comes off", pt: "Quando a proteção falha ou sai" },
    },
    {
      covers: ["principles", "method"],
      title: { en: "Before you turn it on", pt: "Antes de ligar" },
    },
    {
      covers: ["lockout", "permit"],
      title: { en: "Stop, lock, then clean", pt: "Parar, bloquear e só depois limpar" },
    },
  ],
  name: { en: "Machines", pt: "Máquinas" },
  needs: [
    {
      id: "machines",
      words: {
        en: "Each machine, its guards, and who works on it",
        pt: "Cada máquina, suas proteções e quem trabalha nela",
      },
    },
    ...NR_TRAINING_NEEDS,
  ],
  notice: [],
  offeredIn: [],
  online: {
    from: [source("Anexo II, 1"), general("1.7.9 e 1.7.9.1")],
    words: {
      en: "The lessons, yes. The practice is in person, with an instructor.",
      pt: "As aulas, sim. A prática é presencial, com um instrutor.",
    },
  },
  places: [{ country: "BR" }],
  proof: {
    ...NR_TRAINING_PROOF,
    shows: [
      ...NR_TRAINING_PROOF.shows,
      {
        fields: ["attendanceList", "courseMaterial", "instructorResume", "testResult"],
        from: [source("12.16.5 e 12.16.6")],
      },
    ],
    words: {
      en: "The certificate or the attendance list, the course material, the instructors’ resumes and each person’s test. The labor inspector can ask for all of it. With few exceptions, it’s only good at the company that gave it.",
      pt: "O certificado ou a lista de presença, o material do curso, o currículo dos instrutores e a avaliação de cada pessoa. A fiscalização do trabalho pode pedir tudo isso. Com poucas exceções, só vale na empresa que deu o treinamento.",
    },
  },
  subject: "machines",
  texts: [NR_12, NR_1],
  time: {
    minimum: [{ from: [source("12.16.3, c")], minutes: "companySets" }],
    words: {
      en: "The company sets the hours, enough to do the job safely, inside working time.",
      pt: "A empresa define as horas, o bastante para trabalhar com segurança, dentro da jornada.",
    },
  },
  when: {
    again: [{ from: [general("1.7.1.2 e 1.7.1.2.2")], months: "companySets" }],
    first: [{ countedFrom: "newRole", days: 0, from: [source("12.16.3, a")] }],
    onChange: [
      {
        from: [source("12.16.8")],
        words: {
          en: "When the place, the machine or the way of working changes and brings new risks",
          pt: "Quando o local, a máquina ou o jeito de trabalhar muda e traz novos riscos",
        },
      },
      ...NR_TRAINING_ON_CHANGE.slice(1),
    ],
    words: {
      en: "Before working on the machine, and again when a change brings new risks. The company sets how often it repeats.",
      pt: "Antes de trabalhar na máquina, e de novo quando uma mudança traz novos riscos. A empresa define de quanto em quanto tempo ele se repete.",
    },
  },
  who: {
    conditions: [{ roles: ["machineMaintainer", "machineOperator"], work: ["machines"] }],
    from: [source("12.1.1.1, 12.1.4, 12.16.1, 12.16.2 e 12.16.11"), source("Anexo II, 1.1")],
    people: {
      en: "Whoever runs, cleans, repairs or inspects a machine",
      pt: "Quem opera, limpa, conserta ou inspeciona máquinas",
    },
    words: {
      en: "Every company whose people run, clean, repair or inspect machines. Machines moved by hand, home appliances and some portable electric tools are out. Forklifts, other machines that drive themselves and injection molding machines ask for more than this course teaches.",
      pt: "Toda empresa em que alguém opera, limpa, conserta ou inspeciona máquinas. Máquinas movidas à mão, eletrodomésticos e algumas ferramentas elétricas portáteis ficam de fora. Empilhadeiras, outras máquinas autopropelidas e injetoras pedem mais do que este curso ensina.",
    },
  },
};
