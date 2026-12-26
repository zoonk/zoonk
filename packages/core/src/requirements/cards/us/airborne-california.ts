import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ } from "../unsaid";
import { CALIFORNIA } from "./places";
import { CA_AIRBORNE } from "./texts/california-work";

export const usAirborneCalifornia: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "(i)(4)", text: CA_AIRBORNE.id }],
      id: "course",
      words: {
        en: "The signs of these illnesses, how they spread, and your plan against them",
        es: "Las señales de estas enfermedades, cómo se contagian, y tu plan contra ellas",
      },
    },
    {
      by: "person",
      from: [{ article: "(i)(5)", text: CA_AIRBORNE.id }],
      id: "questions",
      who: {
        en: "Somebody who knows the subject and your workplace",
        es: "Alguien que conoce el tema y tu lugar de trabajo",
      },
      words: {
        en: "Questions and answers, within 24 hours when the lessons are on a screen",
        es: "Preguntas y respuestas, en 24 horas cuando las lecciones son en una pantalla",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      again: [
        {
          from: [{ article: "(i)(2)(A) and (B)", text: CA_AIRBORNE.id }],
          kind: "says",
          months: 12,
        },
      ],
      except: [
        {
          for: { does: ["healthCare"], is: { screensForInfections: true } },
          from: [{ article: "(a)(2)", text: CA_AIRBORNE.id }],
          words: {
            en: "Dentists and specialists who send elsewhere whoever may have one of these illnesses, by a written procedure their people are trained in",
            es: "Dentistas y especialistas que envían a otro lugar a quien puede tener una de estas enfermedades, con un procedimiento escrito que su gente conoce",
          },
        },
      ],
      first: [
        {
          countedFrom: "newRole",
          from: [{ article: "(i)(2)(A) and (B)", text: CA_AIRBORNE.id }],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [{ article: "(i)(1)", text: CA_AIRBORNE.id }],
      holds: [NOT_READ],
      id: "exposed",
      lasts: [NOT_READ],
      reaches: [{ does: ["healthCare", "shelterOrJail"] }],
      starts: [
        {
          from: [{ article: "(i)(2)(D)", text: CA_AIRBORNE.id }],
          kind: "says",
          words: {
            en: "The tasks or the protection change",
            es: "Cambian las tareas o la protección",
          },
        },
      ],
      who: {
        en: "Whoever could breathe in these germs from the people they look after",
        es: "Quien puede respirar esos gérmenes de las personas que atiende",
      },
    },
  ],
  id: "us-airborne-california",
  languages: ["es"],
  name: {
    en: "Infections that travel by air, California",
    es: "Infecciones que viajan por el aire, California",
  },
  online: [
    {
      from: [{ article: "(i)(5)", text: CA_AIRBORNE.id }],
      kind: "says",
      words: {
        en: "Yes, if somebody who knows the subject and your plan answers questions within 24 hours.",
        es: "Sí, si alguien que conoce el tema y tu plan responde las preguntas en 24 horas.",
      },
    },
  ],
  places: [CALIFORNIA],
  proof: {
    keepFor: [
      {
        after: "training",
        from: [{ article: "(j)(2)(B)", text: CA_AIRBORNE.id }],
        kind: "says",
        years: 3,
      },
    ],
    keeps: [
      {
        fields: [
          "content",
          "date",
          "instructorQualifications",
          "instructors",
          "jobTitle",
          "personName",
        ],
        from: [{ article: "(j)(2)(A)", text: CA_AIRBORNE.id }],
        kind: "says",
        words: {
          en: "The date, what was taught, who taught it and why they could, and each person’s name and job.",
          es: "La fecha, lo que se enseñó, quién lo enseñó y su preparación, y el nombre y puesto de cada persona.",
        },
      },
    ],
  },
  subject: "airborneInfections",
  texts: [CA_AIRBORNE],
  who: {
    from: [
      { article: "(a)(1)(A)", text: CA_AIRBORNE.id },
      { article: "(a)(1)(E)", text: CA_AIRBORNE.id },
      { article: "(a)(2)", text: CA_AIRBORNE.id },
    ],
    words: {
      en: "Clinics, medical offices, care homes and other health care in California, and homeless shelters, jails and drug treatment. A dentist, or a specialist who doesn’t treat these illnesses, is out by meeting every condition the rule lists.",
      es: "Clínicas, consultorios, hogares de cuidado y otros servicios de salud en California, y también refugios, cárceles y tratamiento de adicciones. Un dentista, o un especialista que no trata estas enfermedades, queda fuera si cumple todas las condiciones de la norma.",
    },
  },
});
