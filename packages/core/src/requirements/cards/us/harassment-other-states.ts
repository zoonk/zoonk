import { type LawGroup, type Requirement } from "../../requirement-contract";
import { EEOC_FILING, EEOC_TIME_LIMITS } from "./lesson-texts";
import { STATES_WITHOUT_HARASSMENT_TRAINING } from "./places";
import { DC_TIPPED } from "./texts/east";
import {
  CFR_1604_11,
  EEOC_HARASSMENT,
  EEOC_PRACTICES,
  ELLERTH,
  TITLE_VII,
} from "./texts/harassment";
import { WA_ISOLATED } from "./texts/washington";

const eeoc = (article: string) => ({ article, text: EEOC_HARASSMENT.id });
const practices = (article: string) => ({ article, text: EEOC_PRACTICES.id });
const rule = (article: string) => ({ article, text: CFR_1604_11.id });
const court = (article: string) => ({ article, text: ELLERTH.id });

const TRAINING = practices("D. Effective Harassment Training");

const shared = {
  again: [{ from: [TRAINING], kind: "says", months: "companySets" }],
  first: [{ kind: "silent", read: [EEOC_PRACTICES.id] }],
  from: [
    TRAINING,
    { article: "section 701(b)", text: TITLE_VII.id },
    { article: "(1)(b) and (4)(b)", text: WA_ISOLATED.id },
    { article: "(a) and (b)", text: DC_TIPPED.id },
  ],
  holds: [{ kind: "notRead" }],
  lasts: [{ kind: "silent", read: [EEOC_PRACTICES.id] }],
  starts: [{ kind: "notRead" }],
} satisfies Partial<LawGroup>;

export const usHarassmentOtherStates: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [TRAINING, eeoc("Harassment; Offensive conduct"), rule("(a)")],
      id: "what-it-is",
      words: {
        en: "What harassment is: about sex, race, religion, age, disability or origin, among others",
        es: "Qué es el acoso: por sexo, raza, religión, edad, discapacidad u origen, entre otros",
      },
    },
    {
      by: "lesson",
      from: [TRAINING],
      id: "examples",
      words: {
        en: "Examples from the kind of work you do",
        es: "Ejemplos del tipo de trabajo que haces",
      },
    },
    {
      by: "lesson",
      from: [TRAINING, rule("(e)")],
      id: "customers",
      words: {
        en: "Harassment by a customer or a supplier counts too",
        es: "El acoso de un cliente o de un proveedor también cuenta",
      },
    },
    {
      by: "lesson",
      from: [TRAINING, rule("(f)")],
      id: "report",
      words: {
        en: "Your rights when you live it or see it, and how to report it",
        es: "Tus derechos cuando lo vives o lo ves, y cómo denunciarlo",
      },
    },
    {
      by: "lesson",
      from: [TRAINING, eeoc("Harassment")],
      id: "retaliation",
      words: {
        en: "No punishing somebody who reports or helps",
        es: "No castigar a quien denuncia o ayuda",
      },
    },
    {
      by: "lesson",
      for: { groups: ["managers"] },
      from: [TRAINING, court("page 765")],
      id: "managers",
      words: {
        en: "What managers do when they see it or hear about it",
        es: "Lo que hace quien supervisa cuando lo ve o se entera",
      },
    },
    {
      by: "company",
      from: [court("page 765"), practices("B. Comprehensive and Effective Harassment Policy")],
      id: "policy",
      keptAs: "part",
      todo: { en: "Give everybody your policy", es: "Dar tu política a todo el personal" },
      words: {
        en: "Your written policy, that everybody gets when they start",
        es: "Tu política por escrito, que cada persona recibe al empezar",
      },
    },
    {
      by: "company",
      from: [
        court("page 765"),
        practices("C. Effective and Accessible Harassment Complaint System"),
      ],
      id: "complaints",
      todo: { en: "Open more than one way to complain", es: "Abrir más de una forma de denunciar" },
      words: {
        en: "More than one way to complain, and somebody who looks into it quickly",
        es: "Más de una forma de denunciar, y alguien que lo investigue rápido",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "defense",
  before: [{ kind: "notRead" }],
  check: [],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      ...shared,
      id: "everybody",
      isEveryone: true,
      who: { en: "Everybody, managers too", es: "Todo el personal, también quien supervisa" },
    },
    {
      ...shared,
      id: "managers",
      leads: true,
      who: { en: "Whoever leads people", es: "Quien tiene gente a cargo" },
    },
  ],
  id: "us-harassment-other-states",
  languages: ["es"],
  lessons: [
    {
      covers: ["what-it-is"],
      picture: "magnifying glass",
      title: { en: "What harassment is, and what it isn’t", es: "Qué es acoso y qué no lo es" },
    },
    {
      covers: ["examples"],
      picture: "smartphone",
      title: {
        en: "Jokes, messages and after-work drinks",
        es: "Bromas, mensajes y salidas después del trabajo",
      },
    },
    {
      covers: ["customers"],
      picture: "storefront",
      title: { en: "The customer isn’t always right", es: "El cliente no siempre tiene la razón" },
    },
    {
      covers: ["report", "retaliation", "policy", "complaints"],
      from: [
        { article: "1-800-669-4000", text: EEOC_FILING.id },
        { article: "180 or 300 days", text: EEOC_TIME_LIMITS.id },
      ],
      picture: "megaphone",
      title: { en: "How to report it here", es: "Cómo denunciarlo aquí" },
    },
    {
      covers: ["managers"],
      picture: "compass rose",
      title: { en: "If you lead people", es: "Si tienes gente a cargo" },
    },
  ],
  name: { en: "Harassment at work", es: "Acoso en el trabajo" },
  needs: [
    { id: "policy", words: { en: "Your policy on harassment", es: "Tu política sobre acoso" } },
    { id: "reportingChannel", words: { en: "How people complain", es: "Cómo se denuncia" } },
    {
      id: "contacts",
      words: {
        en: "Two people anybody can turn to",
        es: "Dos personas a las que cualquiera puede acudir",
      },
    },
  ],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [TRAINING],
      kind: "says",
      words: {
        en: "Yes. The federal agency prefers a live trainer, and says that on a screen people should take part.",
        es: "Sí. La agencia federal prefiere a alguien en vivo, y dice que en una pantalla la gente debe participar.",
      },
    },
  ],
  places: STATES_WITHOUT_HARASSMENT_TRAINING,
  proof: {
    keepFor: [{ kind: "silent", read: [EEOC_PRACTICES.id] }],
    keeps: [{ kind: "silent", read: [EEOC_PRACTICES.id] }],
  },
  subject: "harassment",
  texts: [
    EEOC_PRACTICES,
    EEOC_HARASSMENT,
    CFR_1604_11,
    TITLE_VII,
    ELLERTH,
    WA_ISOLATED,
    DC_TIPPED,
    EEOC_FILING,
    EEOC_TIME_LIMITS,
  ],
  who: {
    from: [
      TRAINING,
      { article: "section 701(b)", text: TITLE_VII.id },
      { article: "Employer Coverage", text: EEOC_HARASSMENT.id },
      { article: "(1)(b) and (4)(b)", text: WA_ISOLATED.id },
      { article: "(a) and (b)", text: DC_TIPPED.id },
    ],
    words: {
      en: "Federal law orders no company to give it. When a manager harasses somebody, what the company did to prevent it can decide the case. Most federal law on harassment starts at 15 employees, this year or last. Washington State has its own training for cleaners, guards and hotel staff who work alone and for their managers, and Washington, D.C., for businesses that pay the tipped wage: this course doesn’t replace those.",
      es: "La ley federal no obliga a ninguna empresa. Cuando alguien que supervisa acosa a otra persona, lo que la empresa hizo para prevenirlo puede decidir el caso. La mayor parte de la ley federal sobre acoso se aplica desde 15 personas empleadas, este año o el anterior. El estado de Washington tiene su propia capacitación para personal de limpieza, seguridad y hoteles que trabaja a solas y para quien lo supervisa, y Washington, D. C., para negocios que pagan el salario reducido por propinas: este curso no las reemplaza.",
    },
  },
};
