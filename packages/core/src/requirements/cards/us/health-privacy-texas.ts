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
            en: "The law changes in a way that affects somebody’s job: within a year of the day it changes",
            es: "La ley cambia y afecta el trabajo de alguien: en un año desde el día del cambio",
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
    line: [
      {
        words: {
          en: "Whoever keeps or uses people’s health information for their work",
          es: "Quien guarda o usa información de salud de otras personas para su trabajo",
        },
      },
    ],
    words: {
      en: "Anybody in Texas who keeps or uses people’s health information for their work, a site or an app too, not only clinics that bill health plans. It comes on top of the federal rule. The law leaves out insurers under their own code and “an employer”, which we read as the files on its own staff.",
      es: "Toda persona o empresa de Texas que guarda o usa información de salud en su trabajo, también un sitio o una app, no solo las clínicas que cobran a seguros. Se suma a la norma federal. La ley deja fuera a las aseguradoras con su propio código y a “un empleador”, que leemos como los expedientes de su propio personal.",
    },
  },
  work: ["healthCare"],
});
