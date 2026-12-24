import { type InPersonRequirement } from "../../requirement-contract";
import { NR_TECHNICAL_LEAD, NR_TRAINING_ON_CHANGE } from "./nr-training";
import { NR_1, NR_35 } from "./texts";

const source = (article: string) => ({ article, text: NR_35.id });
const general = (article: string) => ({ article, text: NR_1.id });

const TEACHER = {
  en: "An instructor who can show they know the subject, with a safety professional answering for the training",
  pt: "Instrutor com proficiência comprovada no assunto, com um profissional de segurança do trabalho respondendo pelo treinamento",
};

export const brHeights: InPersonRequirement = {
  asks: [
    {
      by: "person",
      from: [source("35.4.2.1, a a c e f")],
      id: "risks",
      who: TEACHER,
      words: {
        en: "The rules, the risks of working up high and the accidents that happen most",
        pt: "As normas, os riscos do trabalho em altura e os acidentes mais comuns",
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
        en: "A health check that says the person may work up high",
        pt: "Avaliação de saúde que diga que a pessoa está apta para trabalhar em altura",
      },
    },
  ],
  basis: "law",
  check: [],
  id: "br-heights",
  languages: ["pt"],
  name: { en: "Working at height", pt: "Trabalho em altura" },
  needs: [NR_TECHNICAL_LEAD],
  notice: [],
  offeredIn: [],
  online: {
    from: [source("35.4.5")],
    words: {
      en: "No. Since July 2026 the rule wants all of it in person.",
      pt: "Não. Desde julho de 2026, a norma exige que ele seja todo presencial.",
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
    ],
    words: {
      en: "A certificate with name and signature, content, hours, date, place, instructors, and the signature of who answers for the training.",
      pt: "Um certificado com nome e assinatura, conteúdo, horas, data, local, instrutores e a assinatura de quem responde pelo treinamento.",
    },
  },
  subject: "heights",
  texts: [NR_35, NR_1],
  time: {
    minimum: [{ from: [source("35.4.2.1 e 35.4.2.2")], minutes: 480 }],
    words: { en: "At least 8 hours each time.", pt: "Pelo menos 8 horas de cada vez." },
  },
  when: {
    again: [{ from: [source("35.4.2.2")], months: 24 }],
    first: [{ countedFrom: "newRole", days: 0, from: [source("35.4.2.1")] }],
    onChange: NR_TRAINING_ON_CHANGE,
    words: {
      en: "Before the first job up high, and every 2 years.",
      pt: "Antes do primeiro trabalho em altura, e a cada 2 anos.",
    },
  },
  who: {
    conditions: [{ roles: ["heightWorker"], work: ["heights"] }],
    from: [source("35.2.1 e 35.4.1")],
    people: {
      en: "Whoever works more than 2 meters up",
      pt: "Quem trabalha a mais de 2 metros do chão",
    },
    words: {
      en: "Every company where somebody works more than 2 meters above the level below and could fall.",
      pt: "Toda empresa em que alguém trabalha a mais de 2 metros do nível inferior, com risco de queda.",
    },
  },
};
