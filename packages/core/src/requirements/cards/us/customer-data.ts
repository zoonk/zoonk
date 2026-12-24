import { type Requirement, type RequirementCondition } from "../../requirement-contract";
import { CA_CCPA_ANSWERS, CFR_16_682 } from "./lesson-texts";
import { CALIFORNIA, MASSACHUSETTS } from "./places";
import {
  CA_PRIVACY_7100,
  FTC_PERSONAL_INFORMATION,
  FTC_SAFEGUARDS,
  MA_201_CMR_17,
  NY_BUSINESS_899_BB,
} from "./texts";

const ftc = (article: string) => ({ article, text: FTC_PERSONAL_INFORMATION.id });
const CALIFORNIA_RULE = { article: "7100(a)", text: CA_PRIVACY_7100.id };

const answersInCalifornia: RequirementCondition = {
  company: "coveredByCcpa",
  places: [CALIFORNIA],
  roles: ["privacyRequestHandler"],
};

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
      for: answersInCalifornia,
      from: [CALIFORNIA_RULE],
      id: "california-requests",
      words: {
        en: "In California, what people can ask you about their data, and how to help them do it",
        es: "En California, lo que la gente puede pedirte sobre sus datos, y cómo ayudarla a hacerlo",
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
  basis: "goodPractice",
  check: [],
  id: "us-customer-data",
  languages: ["es"],
  lessons: [
    {
      covers: ["what-is-sensitive"],
      title: { en: "This is personal information", es: "Esto es información personal" },
    },
    {
      covers: ["only-what-is-needed"],
      title: { en: "Ask only for what you need", es: "Pide solo lo que necesitas" },
    },
    {
      covers: ["keep-it-safe", "throw-away"],
      from: [{ article: "(b)", text: CFR_16_682.id }],
      title: { en: "Lock it, then shred it", es: "Guárdala bien y luego destrúyela" },
    },
    {
      covers: ["california-requests"],
      from: [{ article: "45 days, 15 business days", text: CA_CCPA_ANSWERS.id }],
      title: { en: "“What do you know about me?”", es: "“¿Qué saben de mí?”" },
    },
    {
      covers: ["report", "data-rules"],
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
  online: {
    from: [],
    words: {
      en: "Yes. We found no rule on the format.",
      es: "Sí. No encontramos una regla sobre el formato.",
    },
  },
  orderedFor: [
    {
      for: { places: [MASSACHUSETTS] },
      from: [{ article: "17.03(2)(b)(1) and 17.04(8)", text: MA_201_CMR_17.id }],
      words: {
        en: "In Massachusetts, companies that keep people’s names with their card, account or ID numbers: ongoing training, temporary staff too",
        es: "En Massachusetts, empresas que guardan nombres junto con números de tarjeta, cuenta o identificación: capacitación continua, también para el personal temporal",
      },
    },
    {
      for: { work: ["consumerFinance"] },
      from: [{ article: "314.4(e)(1)", text: FTC_SAFEGUARDS.id }],
      words: {
        en: "Companies that lend, prepare taxes, lease cars or do other financial work for people: security training that’s kept up to date",
        es: "Empresas que prestan dinero, preparan impuestos, rentan autos o hacen otro trabajo financiero para personas: capacitación en seguridad que se mantenga al día",
      },
    },
    {
      for: answersInCalifornia,
      from: [CALIFORNIA_RULE],
      words: {
        en: "In companies under California’s privacy law, whoever answers questions about people’s data: all of that law’s rules",
        es: "En empresas sujetas a la ley de privacidad de California, quien responde preguntas sobre datos personales: todas las reglas de esa ley",
      },
    },
  ],
  places: [{ country: "US" }],
  proof: {
    keep: [],
    shows: [],
    words: {
      en: "We found no rule on it. Keep the date, what was taught and who took it.",
      es: "No encontramos una regla. Guarda la fecha, lo que se enseñó y quién participó.",
    },
  },
  subject: "customerData",
  texts: [
    FTC_PERSONAL_INFORMATION,
    MA_201_CMR_17,
    FTC_SAFEGUARDS,
    CA_PRIVACY_7100,
    NY_BUSINESS_899_BB,
    CFR_16_682,
    CA_CCPA_ANSWERS,
  ],
  time: {
    minimum: [],
    words: { en: "We found no rule on hours.", es: "No encontramos una regla sobre horas." },
  },
  when: {
    again: [{ from: [ftc("Employee Training")], months: "companySets" }],
    first: [],
    onChange: [
      {
        from: [ftc("Employee Training")],
        words: { en: "A new risk shows up", es: "Aparece un riesgo nuevo" },
      },
    ],
    words: {
      en: "The company decides. The federal agency suggests a regular schedule.",
      es: "La empresa decide. La agencia federal sugiere un calendario regular.",
    },
  },
  who: {
    conditions: [],
    from: [ftc("Employee Training"), { article: "2(b)(ii)(A)(4)", text: NY_BUSINESS_899_BB.id }],
    people: {
      en: "Whoever sees customers’ data, seasonal and temporary staff too",
      es: "Quien ve datos de clientes, también el personal temporal y de temporada",
    },
    words: {
      en: "No federal law orders it for every company, and some have to give it. New York counts training as part of a reasonable security program for companies that keep its residents’ private data.",
      es: "Ninguna ley federal la exige a todas las empresas, y algunas sí tienen que darla. Nueva York cuenta la capacitación como parte de un programa de seguridad razonable para las empresas que guardan datos privados de sus residentes.",
    },
  },
};
