import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { OSHA_SITE_FALLS } from "./texts/building-sites";
import { OSHA_FALLS } from "./texts/osha";

export const usHeights: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [
        { article: "(a)(3)", text: OSHA_FALLS.id },
        { article: "(a)(1)", text: OSHA_SITE_FALLS.id },
      ],
      id: "dangers",
      who: { en: "Somebody qualified to teach it", es: "Alguien calificado para enseñarlo" },
      words: {
        en: "Where people could fall, and how to avoid it",
        es: "Dónde se puede caer la gente, y cómo evitarlo",
      },
    },
    {
      by: "person",
      from: [
        { article: "(a)(3)(iii) and (iv)", text: OSHA_FALLS.id },
        { article: "(b)(1)", text: OSHA_FALLS.id },
        { article: "(a)(2)(iii)", text: OSHA_SITE_FALLS.id },
      ],
      id: "equipment",
      who: { en: "Somebody qualified to teach it", es: "Alguien calificado para enseñarlo" },
      words: {
        en: "Checking, putting on and using the harness, the ladder or whatever they use",
        es: "Revisar, ponerse y usar el arnés, la escalera o lo que usen",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      again: [silent(OSHA_FALLS)],
      first: [
        {
          countedFrom: "newRole",
          from: [
            { article: "(a)(1)", text: OSHA_FALLS.id },
            { article: "(b)(1)", text: OSHA_FALLS.id },
          ],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [
        { article: "(a)(1)", text: OSHA_FALLS.id },
        { article: "(b)(1)", text: OSHA_FALLS.id },
      ],
      holds: [NOT_READ],
      id: "could-fall",
      lasts: [silent(OSHA_FALLS)],
      reaches: [{ does: ["couldFall"] }],
      starts: [
        {
          from: [{ article: "(c)", text: OSHA_FALLS.id }],
          kind: "says",
          words: {
            en: "A change makes what they learned out of date, or somebody doesn’t know how anymore",
            es: "Un cambio deja atrás lo que aprendieron, o alguien ya no sabe cómo",
          },
        },
      ],
      who: { en: "Whoever could fall", es: "Quien puede caerse" },
    },
    {
      again: [silent(OSHA_SITE_FALLS)],
      first: [silent(OSHA_SITE_FALLS)],
      from: [{ article: "(a)(1)", text: OSHA_SITE_FALLS.id }],
      holds: [NOT_READ],
      id: "on-sites",
      lasts: [silent(OSHA_SITE_FALLS)],
      reaches: [{ does: ["buildingWork"] }],
      starts: [
        {
          from: [{ article: "(c)", text: OSHA_SITE_FALLS.id }],
          kind: "says",
          words: {
            en: "A change makes what they learned out of date, or somebody doesn’t know how anymore",
            es: "Un cambio deja atrás lo que aprendieron, o alguien ya no sabe cómo",
          },
        },
      ],
      who: { en: "Whoever could fall on a building site", es: "Quien puede caerse en una obra" },
    },
  ],
  id: "us-heights",
  languages: ["es"],
  name: { en: "Working up high", es: "Trabajo en alturas" },
  online: [silent(OSHA_FALLS, OSHA_SITE_FALLS)],
  places: [{ country: "US" }],
  proof: {
    keepFor: [
      {
        after: "leaving",
        for: { does: ["buildingWork"] },
        from: [{ article: "(b)(2)", text: OSHA_SITE_FALLS.id }],
        kind: "says",
        words: {
          en: "The latest record of each person, for as long as they work there",
          es: "La última constancia de cada persona, mientras trabaje allí",
        },
        years: 0,
      },
      silent(OSHA_FALLS),
    ],
    keeps: [
      {
        fields: ["personName", "date"],
        for: { does: ["buildingWork"] },
        from: [{ article: "(b)(1)", text: OSHA_SITE_FALLS.id }],
        kind: "says",
        words: {
          en: "The person’s name, the day, and the signature of the teacher or the employer.",
          es: "El nombre de la persona, el día y la firma de quien enseñó o del empleador.",
        },
      },
      silent(OSHA_FALLS),
    ],
  },
  subject: "heights",
  texts: [OSHA_FALLS, OSHA_SITE_FALLS],
  who: {
    from: [
      { article: "(a)(1)", text: OSHA_FALLS.id },
      { article: "(b)(1)", text: OSHA_FALLS.id },
      { article: "(a)(1)", text: OSHA_SITE_FALLS.id },
    ],
    words: {
      en: "Every company where somebody could fall while they work, and uses a harness, a ladder or other equipment for it. It isn’t only about roofs: a loading dock counts. On building sites, everybody who could fall.",
      es: "Toda empresa donde alguien puede caerse mientras trabaja y usa arnés, escalera u otro equipo para eso. No se trata solo de techos: un andén de carga cuenta. En las obras, toda persona que puede caerse.",
    },
  },
});
