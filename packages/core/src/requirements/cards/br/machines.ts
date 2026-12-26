import { type LawWithoutCourse } from "../../requirement-contract";
import { silent } from "../unsaid";
import {
  NR_COST,
  NR_COST_TEXTS,
  NR_OTHERS_PROOF,
  NR_PAID_TIME,
  NR_TECHNICAL_LEAD,
  NR_TECHNICAL_LEAD_FIRST,
  NR_TRAINING_STARTS,
} from "./nr-training";
import { NR_12 } from "./texts/risky-work";
import { NR_1 } from "./texts/work-rules";

const source = (article: string) => ({ article, text: NR_12.id });
const general = (article: string) => ({ article, text: NR_1.id });

/** The risks and guards of each machine there, taught by somebody qualified for it, which no lesson of ours can be. */
const TAUGHT = [source("12.16.3, d e e, e 12.16.3.1")];

const TEACHER = {
  en: "A qualified instructor, under a licensed professional. A small company may use a trained worker of its own",
  pt: "Instrutor qualificado, sob a supervisão de um profissional habilitado. Empresa pequena pode usar alguém da equipe com formação",
};

export const brMachines: LawWithoutCourse = {
  asks: [
    {
      by: "person",
      from: [
        ...TAUGHT,
        source("Anexo II, 1, a"),
        source("Anexo II, 1, b"),
        source("Anexo II, 1, c"),
        source("Anexo II, 1, d"),
      ],
      id: "guards",
      who: TEACHER,
      words: {
        en: "Each machine’s risks and guards: how they work, who may take one off, and what to do when one is damaged",
        pt: "Os riscos e as proteções de cada máquina: como funcionam, quem pode retirar e o que fazer quando uma estraga",
      },
    },
    {
      by: "person",
      from: [
        ...TAUGHT,
        source("Anexo II, 1, e"),
        source("Anexo II, 1, f"),
        source("Anexo II, 1, g"),
        source("Anexo II, 1, h"),
        source("Anexo II, 1, i"),
        source("Anexo II, 1"),
      ],
      id: "practice",
      who: TEACHER,
      words: {
        en: "Practice in working safely: the method, the work permit, and locking the machine to clean, oil or repair it",
        pt: "Prática de trabalho seguro: o método, a permissão de trabalho e o bloqueio da máquina para limpar, lubrificar ou consertar",
      },
    },
    {
      by: "company",
      from: [source("12.16.4")],
      id: "handout",
      todo: { en: "Hand out the course material", pt: "Entregar o material do curso" },
      words: {
        en: "Course material your people understand",
        pt: "Material do curso que o seu pessoal entenda",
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
        en: "Permission to work on the machine, with the job in their record and work card (CTPS)",
        pt: "Autorização para trabalhar na máquina, com a função no registro e na carteira de trabalho (CTPS)",
      },
    },
    NR_PAID_TIME,
  ],
  asksMore: { kind: "notRead" },
  basis: "law",
  before: [NR_TECHNICAL_LEAD_FIRST],
  check: [
    {
      from: [source("12.16.5")],
      mark: null,
      words: { en: "A test for each person", pt: "Uma avaliação de cada pessoa" },
    },
  ],
  cost: NR_COST,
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
      holds: [silent(NR_12, NR_1)],
      id: "them",
      lasts: [{ from: [source("12.16.3, c")], kind: "says", minutes: "companySets" }],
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
  name: { en: "NR-12: Machines", pt: "NR-12: Máquinas" },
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
        en: "Not all of it: the rule wants practice too.",
        pt: "Não inteiro: a norma exige também a prática.",
      },
    },
  ],
  places: [{ country: "BR" }],
  proof: {
    keepFor: NR_OTHERS_PROOF.keepFor,
    keeps: [
      ...NR_OTHERS_PROOF.keeps,
      {
        fields: ["courseMaterial", "instructorResume", "testResult"],
        from: [source("12.16.5 e 12.16.6")],
        kind: "says",
        words: {
          en: "Also the course material, the instructors’ resumes and each test, for the inspector. With few exceptions, the training is only good at the company that gave it.",
          pt: "Também o material do curso, o currículo dos instrutores e cada avaliação, para a fiscalização. Com poucas exceções, o treinamento só vale na empresa que deu.",
        },
      },
    ],
  },
  subject: "machines",
  texts: [NR_12, NR_1, ...NR_COST_TEXTS],
  who: {
    from: [source("12.1.1.1, 12.1.4, 12.16.1, 12.16.2 e 12.16.11"), source("Anexo II, 1.1")],
    leavesOut: [
      {
        from: [{ article: "12.1.1.1, 12.1.4, 12.16.1, 12.16.2 e 12.16.11", text: NR_12.id }],
        quote:
          "12.1.4 Esta NR não se aplica: a) às máquinas e equipamentos movidos ou impulsionados por força humana ou animal … c) às máquinas e equipamentos classificados como eletrodomésticos … e) às ferramentas portáteis e ferramentas transportáveis (semiestacionárias), operadas eletricamente",
        words: {
          en: "Machines moved by hand, home appliances and portable electric tools",
          pt: "Máquinas movidas à mão, eletrodomésticos e ferramentas elétricas portáteis",
        },
      },
    ],
    words: {
      en: "Every company whose people run, clean, repair or inspect machines. Forklifts and injection molding machines ask for training of their own.",
      pt: "Toda empresa em que alguém opera, limpa, conserta ou inspeciona máquinas. Empilhadeiras e injetoras pedem treinamento próprio.",
    },
  },
  work: ["machines"],
};
