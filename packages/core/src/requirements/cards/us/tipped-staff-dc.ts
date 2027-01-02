import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { WASHINGTON_DC } from "./places";
import { DC_TIPPED } from "./texts/east";

export const usTippedStaffDc: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "(a)(3)", text: DC_TIPPED.id }],
      id: "course",
      words: {
        en: "Sexual harassment by coworkers, managers and customers: how to answer it, step in and prevent it",
        es: "El acoso sexual de colegas, supervisores y clientes: cómo responder, intervenir y prevenirlo",
      },
    },
    {
      by: "company",
      from: [{ article: "(d)", text: DC_TIPPED.id }],
      id: "report",
      todo: {
        en: "Tell D.C.’s office who finished it",
        es: "Avisar a la oficina de D.C. quién la terminó",
      },
      words: {
        en: "Telling D.C.’s office who finished it with a school it certified, within 30 working days",
        es: "Avisar a la oficina de D.C. quién la terminó con una escuela que ella certificó, en 30 días hábiles",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      again: [silent(DC_TIPPED)],
      first: [
        {
          countedFrom: "firstDay",
          from: [{ article: "(b)(1)", text: DC_TIPPED.id }],
          kind: "says",
          limits: [{ days: 90 }],
          words: {
            en: "Not whoever took it in the last 2 years.",
            es: "No quien la tomó en los últimos 2 años.",
          },
        },
      ],
      from: [{ article: "(a) and (b)", text: DC_TIPPED.id }],
      holds: [NOT_READ],
      id: "everybody",
      isEveryone: true,
      lasts: [silent(DC_TIPPED)],
      starts: [silent(DC_TIPPED)],
      who: { en: "Everybody who works there", es: "Toda persona que trabaja allí" },
    },
    {
      again: [{ from: [{ article: "(b)(3)", text: DC_TIPPED.id }], kind: "says", months: 24 }],
      first: [
        {
          countedFrom: "firstDay",
          from: [{ article: "(b)(1)", text: DC_TIPPED.id }],
          kind: "says",
          limits: [{ days: 90 }],
          words: {
            en: "Not whoever took it in the last 2 years.",
            es: "No quien la tomó en los últimos 2 años.",
          },
        },
      ],
      from: [{ article: "(b)(3)", text: DC_TIPPED.id }],
      holds: [NOT_READ],
      id: "managers",
      lasts: [silent(DC_TIPPED)],
      leads: true,
      starts: [silent(DC_TIPPED)],
      who: { en: "Whoever leads people", es: "Quien tiene gente a cargo" },
    },
    {
      again: [{ from: [{ article: "(c)", text: DC_TIPPED.id }], kind: "says", months: 24 }],
      first: [silent(DC_TIPPED)],
      from: [{ article: "(c)", text: DC_TIPPED.id }],
      holds: [NOT_READ],
      id: "owners",
      lasts: [silent(DC_TIPPED)],
      starts: [silent(DC_TIPPED)],
      who: { en: "Owners and operators", es: "Dueños y operadores" },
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
      from: [
        { article: "(b)(1)", text: DC_TIPPED.id },
        { article: "(a)(1) and (b)", text: DC_TIPPED.id },
      ],
      kind: "says",
      words: {
        en: "Yes, from D.C.’s own office or a provider on its list. A course of ours wouldn’t count.",
        es: "Sí, de la propia oficina de D.C. o de un proveedor de su lista. Un curso nuestro no contaría.",
      },
    },
  ],
  places: [WASHINGTON_DC],
  proof: {
    keepFor: [silent(DC_TIPPED)],
    keeps: [
      {
        fields: ["personName", "date"],
        from: [{ article: "(d)", text: DC_TIPPED.id }],
        kind: "says",
        words: {
          en: "What you sent D.C.’s office for each person.",
          es: "Lo que enviaste a la oficina de D.C. por cada persona.",
        },
      },
    ],
  },
  subject: "tippedStaff",
  texts: [DC_TIPPED],
  who: {
    from: [{ article: "(a) and (b)", text: DC_TIPPED.id }],
    line: [
      {
        words: {
          en: "Businesses that pay the lower wage for people who get tips",
          es: "Negocios que pagan el salario más bajo de quienes reciben propinas",
        },
      },
    ],
    words: {
      en: "Businesses in Washington, D.C., that pay anybody the lower wage for people who get tips.",
      es: "Negocios de Washington, D.C., que pagan a alguien el salario más bajo para quien recibe propinas.",
    },
  },
});
