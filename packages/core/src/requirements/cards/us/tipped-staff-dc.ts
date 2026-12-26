import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { WASHINGTON_DC } from "./places";
import { DC_TIPPED } from "./texts";

const source = (article: string) => ({ article, text: DC_TIPPED.id });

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
  id: "us-tipped-staff-dc",
  languages: ["es"],
  name: {
    en: "Harassment: businesses with tips, Washington, D.C.",
    es: "Acoso: negocios con propinas, Washington, D. C.",
  },
  online: {
    from: [source("(a)(1) and (b)")],
    words: {
      en: "Yes, from D.C.’s own office or a provider on its list. A course of ours wouldn’t count.",
      es: "Sí, de la oficina de D. C. o de alguien de su lista. Un curso nuestro no contaría.",
    },
  },
  places: [WASHINGTON_DC],
  subject: "tippedStaff",
  texts: [DC_TIPPED],
  when: {
    again: [{ for: { roles: ["manager"] }, from: [source("(b)(3) and (c)")], months: 24 }],
    first: [{ countedFrom: "firstDay", days: 90, from: [source("(b)(1)")] }],
    words: {
      en: "Within 90 days of the first day. Managers and owners, every 2 years.",
      es: "En los 90 días después del primer día. Quien supervisa y los dueños, cada 2 años.",
    },
  },
  who: {
    conditions: [{ company: "paysTippedWage" }],
    from: [source("(b) and (c)")],
    people: { en: "Everybody, owners too", es: "Todo el personal, también los dueños" },
    words: {
      en: "Businesses in Washington, D.C., that pay anybody the lower wage for people who get tips.",
      es: "Negocios de Washington, D. C., que pagan a alguien el salario reducido por propinas.",
    },
  },
});
