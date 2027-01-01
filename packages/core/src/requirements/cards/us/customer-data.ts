import { type LawGroup, type Requirement } from "../../requirement-contract";
import { CA_CCPA_ANSWERS, CFR_16_682 } from "./lesson-texts";
import { CA_CONSUMER_PRIVACY, CA_PRIVACY_7100 } from "./texts/california-customers";
import { MA_201_CMR_17 } from "./texts/east";
import { FTC_PERSONAL_INFORMATION, FTC_SAFEGUARDS } from "./texts/federal";
import { NY_BUSINESS_899_BB } from "./texts/new-york";

const ftc = (article: string) => ({ article, text: FTC_PERSONAL_INFORMATION.id });
const CALIFORNIA_RULE = { article: "7100(a)", text: CA_PRIVACY_7100.id };

const UNDER_CALIFORNIA = {
  en: "Under California’s privacy law",
  es: "Bajo la ley de privacidad de California",
};

const shared = {
  again: [{ from: [ftc("Employee Training")], kind: "says", months: "companySets" }],
  first: [{ kind: "silent", read: [FTC_PERSONAL_INFORMATION.id] }],
  from: [ftc("Employee Training"), { article: "2(b)(ii)(A)(4)", text: NY_BUSINESS_899_BB.id }],
  holds: [{ kind: "notRead" }],
  lasts: [{ kind: "silent", read: [FTC_PERSONAL_INFORMATION.id] }],
  starts: [
    {
      from: [ftc("Employee Training")],
      kind: "says",
      words: { en: "A new risk shows up", es: "Aparece un riesgo nuevo" },
    },
  ],
} satisfies Partial<LawGroup>;

export const usCustomerData: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [ftc("1. Take stock")],
      id: "what-is-sensitive",
      words: {
        en: "What counts as personal information, and which kind hurts most if it leaks",
        es: "Qué cuenta como información personal, y cuál hace más daño si se filtra",
      },
    },
    {
      by: "lesson",
      from: [ftc("2. Scale down")],
      id: "only-what-is-needed",
      words: {
        en: "Asking for, keeping and opening only what the job needs",
        es: "Pedir, guardar y abrir solo lo que necesita el trabajo",
      },
    },
    {
      by: "lesson",
      from: [ftc("3. Lock it")],
      id: "keep-it-safe",
      words: {
        en: "Locked drawers, locked screens and careful sending",
        es: "Cajones cerrados, pantallas bloqueadas y cuidado al enviar",
      },
    },
    {
      by: "lesson",
      from: [ftc("4. Pitch it")],
      id: "throw-away",
      words: {
        en: "Getting rid of paper and files so nobody can read them",
        es: "Desechar papeles y archivos para que nadie pueda leerlos",
      },
    },
    {
      by: "lesson",
      from: [ftc("Employee Training; 5. Plan ahead")],
      id: "report",
      words: {
        en: "Telling somebody at once about a lost laptop or a leak",
        es: "Avisar de inmediato si se pierde una computadora o se filtran datos",
      },
    },
    {
      by: "lesson",
      for: { groups: ["request-handlers"] },
      from: [CALIFORNIA_RULE],
      id: "california-requests",
      when: UNDER_CALIFORNIA,
      words: {
        en: "In California, what people can ask you about their data, and how to help them do it",
        es: "En California, lo que la gente puede pedirte sobre sus datos, y cómo ayudarla a hacerlo",
      },
    },
    {
      by: "company",
      from: [{ article: "7100(b)", text: CA_PRIVACY_7100.id }],
      id: "training-policy",
      todo: {
        en: "With the data of 10 million Californians, write how you train",
        es: "Con datos de 10 millones de californianos, escribir cómo capacitas",
      },
      when: UNDER_CALIFORNIA,
      words: {
        en: "A written policy on this training, once you get, sell or share the data of 10 million Californians or more in a year",
        es: "Una política por escrito sobre esta capacitación, si recibes, vendes o compartes datos de 10 millones de californianos o más en un año",
      },
    },
    {
      by: "company",
      from: [ftc("Employee Training"), ftc("5. Plan ahead")],
      id: "data-rules",
      keptAs: "part",
      todo: {
        en: "Write your rules on personal information",
        es: "Escribir tus reglas sobre datos personales",
      },
      words: {
        en: "Your rules on personal information, and somebody in charge when something goes wrong",
        es: "Tus reglas sobre información personal, y alguien a cargo cuando algo sale mal",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "goodPractice",
  before: [{ kind: "notRead" }],
  check: [],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      ...shared,
      id: "them",
      who: {
        en: "Whoever sees customers’ data, seasonal and temporary staff too",
        es: "Quien ve datos de clientes, también el personal temporal y de temporada",
      },
    },
    {
      ...shared,
      id: "request-handlers",
      who: {
        en: "Whoever answers people about their data",
        es: "Quien responde a la gente sobre sus datos",
      },
    },
  ],
  id: "us-customer-data",
  languages: ["es"],
  lessons: [
    {
      covers: ["what-is-sensitive"],
      picture: "id badge",
      title: { en: "This is personal information", es: "Esto es información personal" },
    },
    {
      covers: ["only-what-is-needed"],
      picture: "application form",
      title: { en: "Ask only for what you need", es: "Pide solo lo que necesitas" },
    },
    {
      covers: ["keep-it-safe", "throw-away"],
      from: [{ article: "(b)", text: CFR_16_682.id }],
      picture: "padlock",
      title: { en: "Lock it, then shred it", es: "Guárdala bien y luego destrúyela" },
    },
    {
      covers: ["california-requests"],
      from: [{ article: "45 days, 15 business days", text: CA_CCPA_ANSWERS.id }],
      picture: "speech bubble",
      title: { en: "“What do you know about me?”", es: "“¿Qué saben de mí?”" },
    },
    {
      covers: ["report", "data-rules"],
      picture: "water drop",
      title: { en: "Something got out: tell us now", es: "Algo se filtró: avisa ahora" },
    },
  ],
  name: { en: "Customers’ data", es: "Datos de los clientes" },
  needs: [
    {
      id: "policy",
      words: {
        en: "Your rules on personal information",
        es: "Tus reglas sobre información personal",
      },
    },
    {
      id: "contacts",
      words: { en: "Who to tell when something leaks", es: "A quién avisar cuando algo se filtra" },
    },
  ],
  notice: [],
  offeredIn: [],
  online: [{ kind: "silent", read: [FTC_PERSONAL_INFORMATION.id] }],
  orderedFor: [
    {
      from: [
        { article: "17.03(2)(b)(1) and 17.04(8)", text: MA_201_CMR_17.id },
        { article: "17.02, personal information", text: MA_201_CMR_17.id },
        { article: "17.02, public information", text: MA_201_CMR_17.id },
      ],
      words: {
        en: "Companies anywhere that keep or handle the names of people in Massachusetts with card, account or ID numbers that aren’t public: ongoing training, temporary staff too",
        es: "Empresas de cualquier lugar que guardan o manejan nombres de personas de Massachusetts junto con números de tarjeta, cuenta o identificación que no son públicos: capacitación continua, también para el personal temporal",
      },
    },
    {
      from: [{ article: "314.4(e)(1)", text: FTC_SAFEGUARDS.id }],
      words: {
        en: "Companies that lend, prepare taxes, lease cars or do other financial work for people: security training that’s kept up to date",
        es: "Empresas que prestan dinero, preparan impuestos, rentan autos o hacen otro trabajo financiero para personas: capacitación en seguridad que se mantenga al día",
      },
    },
    {
      from: [CALIFORNIA_RULE, { article: "(d)(1)", text: CA_CONSUMER_PRIVACY.id }],
      words: {
        en: "In for-profit companies under California’s privacy law, the CCPA, whoever answers questions about people’s data: all of that law’s rules",
        es: "En empresas con fines de lucro sujetas a la ley de privacidad de California, la CCPA, quien responde preguntas sobre datos personales: todas las reglas de esa ley",
      },
    },
  ],
  places: [{ country: "US" }],
  proof: {
    keepFor: [{ kind: "silent", read: [FTC_PERSONAL_INFORMATION.id] }],
    keeps: [{ kind: "silent", read: [FTC_PERSONAL_INFORMATION.id] }],
  },
  subject: "customerData",
  texts: [
    CA_CONSUMER_PRIVACY,
    FTC_PERSONAL_INFORMATION,
    MA_201_CMR_17,
    FTC_SAFEGUARDS,
    CA_PRIVACY_7100,
    NY_BUSINESS_899_BB,
    CFR_16_682,
    CA_CCPA_ANSWERS,
  ],
  who: {
    alsoIn: [
      {
        places: [{ country: "US", region: "NY" }],
        words: {
          en: "New York counts training as part of a reasonable security program for companies that keep its residents’ private data.",
          es: "Nueva York cuenta la capacitación como parte de un programa de seguridad razonable para las empresas que guardan datos privados de sus residentes.",
        },
      },
    ],
    from: [ftc("Employee Training"), { article: "2(b)(ii)(A)(4)", text: NY_BUSINESS_899_BB.id }],
    line: [
      {
        words: {
          en: "By law, whoever lends or prepares taxes, and some with data on people in Massachusetts or California",
          es: "Por ley, quien presta dinero o prepara impuestos, y a veces quien guarda datos de gente de Massachusetts o California",
        },
      },
    ],
    words: {
      en: "No federal law orders it for every company, and some have to give it.",
      es: "Ninguna ley federal la exige a todas las empresas, y algunas sí tienen que darla.",
    },
  },
};
