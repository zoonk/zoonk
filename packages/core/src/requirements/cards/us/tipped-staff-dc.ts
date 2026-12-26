import { type LawGroup, type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { WASHINGTON_DC } from "./places";
import { DC_TIPPED } from "./texts/east";

const source = (article: string) => ({ article, text: DC_TIPPED.id });

const shared = {
  again: [
    { for: { groups: ["managers"] }, from: [source("(b)(3) and (c)")], kind: "says", months: 24 },
    { kind: "notRead" },
  ],
  first: [
    { countedFrom: "firstDay", from: [source("(b)(1)")], kind: "says", limits: [{ days: 90 }] },
  ],
  from: [source("(b) and (c)")],
  holds: [{ kind: "notRead" }],
  lasts: [{ kind: "notRead" }],
  reaches: [{ is: { paysTippedWage: true } }],
  starts: [{ kind: "notRead" }],
} satisfies Partial<LawGroup>;

export const usTippedStaffDc: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [source("(a)(3)")],
      id: "course",
      words: {
        en: "Answering, stepping in and preventing harassment by colleagues, managers and customers",
        es: "Responder, intervenir y prevenir el acoso de colegas, jefes y clientes",
      },
    },
    {
      by: "company",
      from: [source("(d)")],
      id: "report",
      todo: {
        en: "Tell the Office of Human Rights who took it",
        es: "Avisar a la Oficina de Derechos Humanos quién la tomó",
      },
      words: {
        en: "Telling D.C.’s Office of Human Rights within 30 business days of each training",
        es: "Avisar a la Oficina de Derechos Humanos de D. C. en 30 días hábiles después de cada capacitación",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      ...shared,
      id: "everybody",
      isEveryone: true,
      who: { en: "Everybody, owners too", es: "Todo el personal, también los dueños" },
    },
    {
      ...shared,
      id: "managers",
      leads: true,
      who: { en: "Whoever leads people", es: "Quien tiene gente a cargo" },
    },
  ],
  id: "us-tipped-staff-dc",
  languages: ["es"],
  name: {
    en: "Harassment: businesses with tips, Washington, D.C.",
    es: "Acoso: negocios con propinas, Washington, D. C.",
  },
  online: [
    {
      from: [source("(a)(1) and (b)")],
      kind: "says",
      words: {
        en: "Yes, from D.C.’s own office or a provider on its list. A course of ours wouldn’t count.",
        es: "Sí, de la oficina de D. C. o de alguien de su lista. Un curso nuestro no contaría.",
      },
    },
  ],
  places: [WASHINGTON_DC],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "tippedStaff",
  texts: [DC_TIPPED],
  who: {
    from: [source("(b) and (c)")],
    words: {
      en: "Businesses in Washington, D.C., that pay anybody the lower wage for people who get tips.",
      es: "Negocios de Washington, D. C., que pagan a alguien el salario reducido por propinas.",
    },
  },
});
