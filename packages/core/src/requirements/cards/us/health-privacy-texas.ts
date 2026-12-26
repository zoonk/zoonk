import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { TEXAS } from "./places";
import { TX_HEALTH_PRIVACY } from "./texts/south";

export const usHealthPrivacyTexas: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "181.101(a)", text: TX_HEALTH_PRIVACY.id }],
      id: "course",
      words: {
        en: "What Texas’s law and the federal one say about health information, as far as each job needs it",
        es: "Lo que dicen la ley de Texas y la federal sobre la información de salud, según lo que necesita cada puesto",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      again: [silent(TX_HEALTH_PRIVACY)],
      first: [
        {
          countedFrom: "firstDay",
          from: [{ article: "181.101(b)", text: TX_HEALTH_PRIVACY.id }],
          kind: "says",
          limits: [{ days: 90 }],
        },
      ],
      from: [{ article: "181.101(a)", text: TX_HEALTH_PRIVACY.id }],
      holds: [NOT_READ],
      id: "employees",
      isEveryone: true,
      lasts: [silent(TX_HEALTH_PRIVACY)],
      starts: [
        {
          from: [{ article: "181.101(c)", text: TX_HEALTH_PRIVACY.id }],
          kind: "says",
          words: {
            en: "The law changes in a way that affects somebody’s job: soon, and within a year at most",
            es: "La ley cambia y afecta el trabajo de alguien: pronto, y en un año como máximo",
          },
        },
      ],
      who: { en: "Every employee, by their job", es: "Cada persona empleada, según su puesto" },
    },
  ],
  id: "us-health-privacy-texas",
  languages: ["es"],
  name: {
    en: "Health information and privacy, Texas",
    es: "Información de salud y privacidad, Texas",
  },
  online: [silent(TX_HEALTH_PRIVACY)],
  places: [TEXAS],
  proof: {
    keepFor: [
      {
        after: "event",
        from: [{ article: "181.101(d)", text: TX_HEALTH_PRIVACY.id }],
        kind: "says",
        words: {
          en: "Until 6 years after the day the person signed it",
          es: "Hasta 6 años después del día en que la persona la firmó",
        },
        years: 6,
      },
    ],
    keeps: [
      {
        fields: ["personName", "personSignature", "date"],
        from: [{ article: "181.101(d)", text: TX_HEALTH_PRIVACY.id }],
        kind: "says",
        words: {
          en: "A statement each person signed, saying they finished it.",
          es: "Una declaración que cada persona firmó, diciendo que la terminó.",
        },
      },
    ],
  },
  subject: "healthPrivacyTexas",
  texts: [TX_HEALTH_PRIVACY],
  who: {
    from: [
      { article: "181.001(b)(2)", text: TX_HEALTH_PRIVACY.id },
      { article: "181.101(a)", text: TX_HEALTH_PRIVACY.id },
      { article: "181.051", text: TX_HEALTH_PRIVACY.id },
    ],
    leavesOut: [
      {
        from: [{ article: "181.051", text: TX_HEALTH_PRIVACY.id }],
        words: {
          en: "Insurers, and “an employer”, which we read as the files on its own staff",
          es: "Aseguradoras, y “un empleador”, que leemos como los expedientes de su propio personal",
        },
      },
    ],
    line: [
      {
        words: {
          en: "Whoever keeps or uses people’s health information for their work",
          es: "Quien guarda o usa información de salud de otras personas para su trabajo",
        },
      },
    ],
    words: {
      en: "Whoever keeps or uses people’s health information for their work in Texas, a site or an app too. It comes on top of the federal rule.",
      es: "Quien guarda o usa información de salud en su trabajo en Texas, también un sitio o una app. Se suma a la norma federal.",
    },
  },
  work: ["healthCare"],
});
