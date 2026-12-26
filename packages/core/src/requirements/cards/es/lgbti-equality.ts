import { type LawGroup, type Requirement } from "../../requirement-contract";
import { LEY_15_2022, LEY_4_2023, RD_1026_2024 } from "./texts";

const decree = (article: string) => ({ article, text: RD_1026_2024.id });
const law = (article: string) => ({ article, text: LEY_4_2023.id });

const TRAINING = decree("anexo I, cuarto");

const shared = {
  again: [{ kind: "silent", read: [RD_1026_2024.id] }],
  first: [{ kind: "silent", read: [RD_1026_2024.id] }],
  from: [law("art. 15.1"), decree("art. 2.1, 2.2, 3 y anexo I, cuarto")],
  holds: [{ kind: "notRead" }],
  lasts: [{ kind: "silent", read: [RD_1026_2024.id] }],
  reaches: [
    { count: { min: 51, of: "company" } },
    { count: { min: 51, of: "countedInSpain" }, is: { endedContracts: true } },
  ],
  starts: [{ kind: "notRead" }],
} satisfies Partial<LawGroup>;

export const esLgbtiEquality: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [TRAINING, law("art. 3")],
      id: "basic-ideas",
      words: {
        en: "The basic ideas: sexual orientation, sexual identity, gender expression and diverse families",
        es: "Las ideas básicas: orientación sexual, identidad sexual, expresión de género y familias diversas",
      },
    },
    {
      by: "lesson",
      from: [TRAINING],
      id: "rights",
      words: {
        en: "LGBTI people’s rights at work: equal treatment and no discrimination",
        es: "Los derechos de las personas LGTBI en el trabajo: igualdad de trato y no discriminación",
      },
    },
    {
      by: "lesson",
      from: [TRAINING],
      id: "our-measures",
      words: {
        en: "What the company agreed to do, and who it’s for",
        es: "Qué medidas acordó la empresa, y para quién son",
      },
    },
    {
      by: "lesson",
      from: [TRAINING],
      id: "trans-support",
      words: {
        en: "How the company supports trans people at work, if it has a protocol for it",
        es: "Cómo acompaña la empresa a las personas trans, si tiene un protocolo para ello",
      },
    },
    {
      by: "lesson",
      from: [TRAINING, decree("anexo II")],
      id: "harassment-protocol",
      words: {
        en: "The protocol against harassment: how to spot it, prevent it and report it",
        es: "El protocolo contra el acoso: cómo detectarlo, prevenirlo y denunciarlo",
      },
    },
    {
      by: "lesson",
      from: [TRAINING],
      id: "language",
      words: { en: "Respectful words", es: "Un lenguaje respetuoso" },
    },
    {
      by: "lesson",
      for: { groups: ["recruiters"] },
      from: [decree("anexo I, segundo")],
      id: "hiring",
      words: {
        en: "Choosing people without stereotypes, for whoever takes part in hiring",
        es: "Elegir sin estereotipos, para quien participa en la selección",
      },
    },
    {
      by: "company",
      from: [law("art. 15.1"), decree("art. 4, 5 y 8.3")],
      id: "agreed-measures",
      todo: { en: "Agree on measures with your staff", es: "Acordar medidas con la plantilla" },
      words: {
        en: "A set of measures agreed with the people who represent the staff",
        es: "Un conjunto de medidas acordado con la representación de la plantilla",
      },
    },
    {
      by: "company",
      from: [law("art. 15.1"), decree("art. 8.4 y anexo II")],
      id: "protocol",
      keptAs: "part",
      todo: {
        en: "Write a protocol against harassment",
        es: "Escribir un protocolo frente al acoso",
      },
      words: {
        en: "A protocol against harassment and violence, on its own or inside the general one",
        es: "Un protocolo frente al acoso y la violencia, propio o dentro del general",
      },
    },
    {
      by: "company",
      from: [TRAINING],
      id: "training-plan",
      todo: {
        en: "Put this training in your training plan",
        es: "Incluirla en tu plan de formación",
      },
      words: {
        en: "This training inside the company’s training plan",
        es: "Esta formación dentro del plan de formación de la empresa",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "law",
  before: [{ kind: "notRead" }],
  check: [],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      ...shared,
      id: "everybody",
      isEveryone: true,
      who: {
        en: "Everybody, managers and leadership included",
        es: "Toda la plantilla, también mandos y dirección",
      },
    },
    {
      ...shared,
      id: "recruiters",
      who: { en: "Whoever takes part in hiring", es: "Quien participa en la contratación" },
    },
  ],
  id: "es-lgbti-equality",
  languages: ["es"],
  lessons: [
    {
      covers: ["basic-ideas"],
      title: { en: "What each word means", es: "Qué significa cada palabra" },
    },
    {
      covers: ["rights", "our-measures", "agreed-measures", "training-plan"],
      from: [{ article: "art. 9", text: LEY_15_2022.id }],
      title: { en: "The same rights, every day", es: "Los mismos derechos, cada día" },
    },
    {
      covers: ["language", "trans-support"],
      title: { en: "Say it with respect", es: "Dilo con respeto" },
    },
    {
      covers: ["harassment-protocol", "protocol"],
      title: { en: "When it’s harassment", es: "Cuando es acoso" },
    },
    {
      covers: ["hiring"],
      title: { en: "Choosing for the job, nothing else", es: "Elegir por el puesto, y nada más" },
    },
  ],
  name: { en: "LGBTI equality at work", es: "Igualdad LGTBI en el trabajo" },
  needs: [
    {
      id: "policy",
      words: {
        en: "Your LGBTI measures, your protocol against harassment and, if you have one, the one to support trans people",
        es: "Las medidas LGTBI de la empresa, el protocolo frente al acoso y, si lo hay, el de acompañamiento a personas trans",
      },
    },
    {
      id: "reportingChannel",
      words: {
        en: "Where to report, and who looks into it",
        es: "Dónde denunciar, y quién lo investiga",
      },
    },
  ],
  notice: [],
  offeredIn: [],
  online: [{ kind: "silent", read: [RD_1026_2024.id] }],
  places: [{ country: "ES" }],
  proof: {
    keepFor: [{ kind: "silent", read: [RD_1026_2024.id] }],
    keeps: [{ kind: "silent", read: [RD_1026_2024.id] }],
  },
  subject: "lgbtiEquality",
  texts: [RD_1026_2024, LEY_4_2023, LEY_15_2022],
  who: {
    from: [law("art. 15.1"), decree("art. 2.1, 2.2, 3 y anexo I, cuarto")],
    words: {
      en: "Companies with more than 50 people, counting every workplace and every kind of contract. Part-time people count as one each, and so does each 100 days worked under a contract that ended in the last 6 months. For smaller companies it’s optional.",
      es: "Empresas de más de 50 personas, sumando todos los centros y todos los tipos de contrato. Quien trabaja a tiempo parcial cuenta como una, y también cada 100 días trabajados con un contrato que terminó en los últimos 6 meses. Para las más pequeñas es voluntario.",
    },
  },
};
