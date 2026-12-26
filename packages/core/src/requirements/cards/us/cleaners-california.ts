import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ } from "../unsaid";
import { CALIFORNIA } from "./places";
import { CA_CLEANERS } from "./texts/california-work";

export const usCleanersCalifornia: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [
        { article: "(a)", text: CA_CLEANERS.id },
        { article: "(d)", text: CA_CLEANERS.id },
      ],
      id: "course",
      who: {
        en: "For cleaners, somebody from an organization on the state’s list",
        es: "Para el personal de limpieza, alguien de una organización de la lista del estado",
      },
      words: {
        en: "Sexual violence and harassment, with the state’s own content for cleaners",
        es: "Violencia y acoso sexual, con el contenido del propio estado para personal de limpieza",
      },
    },
    {
      by: "company",
      from: [
        { article: "(e)(4)", text: CA_CLEANERS.id },
        { article: "(e)(4), the sign-in sheet", text: CA_CLEANERS.id },
      ],
      id: "form",
      todo: { en: "Sign the state’s form", es: "Firmar el formulario del estado" },
      words: {
        en: "The state’s form, signed, and a sheet where each person signs in and out",
        es: "El formulario del estado, firmado, y una hoja donde cada persona firma al entrar y al salir",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      again: [{ from: [{ article: "(a)", text: CA_CLEANERS.id }], kind: "says", months: 24 }],
      first: [NOT_READ],
      from: [{ article: "(a)", text: CA_CLEANERS.id }],
      holds: [NOT_READ],
      id: "cleaners",
      lasts: [NOT_READ],
      reaches: [{ does: ["cleansBuildings"] }],
      starts: [NOT_READ],
      who: { en: "Whoever cleans", es: "Quien limpia" },
    },
    {
      again: [{ from: [{ article: "(a)", text: CA_CLEANERS.id }], kind: "says", months: 24 }],
      first: [NOT_READ],
      from: [{ article: "(a)", text: CA_CLEANERS.id }],
      holds: [NOT_READ],
      id: "managers",
      lasts: [NOT_READ],
      leads: true,
      reaches: [{ does: ["cleansBuildings"] }],
      starts: [NOT_READ],
      who: { en: "Whoever leads them", es: "Quien supervisa a esa gente" },
    },
  ],
  id: "us-cleaners-california",
  languages: ["es"],
  name: {
    en: "Harassment: cleaning companies, California",
    es: "Acoso: empresas de limpieza, California",
  },
  online: [
    {
      from: [{ article: "(a)", text: CA_CLEANERS.id }],
      kind: "says",
      words: { en: "No. It’s in person.", es: "No. Es en persona." },
    },
  ],
  places: [CALIFORNIA],
  proof: {
    keepFor: [NOT_READ],
    keeps: [
      {
        fields: ["attendanceList", "personSignature"],
        from: [
          { article: "(e)(4)", text: CA_CLEANERS.id },
          { article: "(e)(4), the sign-in sheet", text: CA_CLEANERS.id },
        ],
        kind: "says",
        words: {
          en: "The state’s signed form, and the sheet where each person signed in and out.",
          es: "El formulario firmado del estado, y la hoja donde cada persona firmó al entrar y al salir.",
        },
      },
    ],
  },
  subject: "cleanersHarassment",
  texts: [CA_CLEANERS],
  who: {
    from: [
      { article: "(a)", text: CA_CLEANERS.id },
      { article: "(a), in place of the other", text: CA_CLEANERS.id },
    ],
    words: {
      en: "Companies whose people clean other companies’ buildings. A guard isn’t a cleaner. It takes the place of the state’s other training on harassment when it covers as much.",
      es: "Empresas cuyo personal limpia edificios de otras empresas. Un guardia no es personal de limpieza. Reemplaza la otra capacitación del estado sobre acoso si cubre lo mismo.",
    },
  },
});
