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
      from: [{ article: "(j)(2)(A)", text: CA_AIRBORNE.id }],
      id: "questions",
      who: {
        en: "Somebody who knows the subject and your workplace",
        es: "Alguien que conoce el tema y tu lugar de trabajo",
      },
      words: {
        en: "Somebody trained who answers questions",
        es: "Alguien con preparación que responde preguntas",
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
      reaches: [{ does: ["healthCare"] }],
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
        en: "Whoever could breathe in germs from patients",
        es: "Quien puede respirar gérmenes de pacientes",
      },
    },
  ],
  id: "us-airborne-california",
  languages: ["es"],
  name: {
    en: "Infections that travel by air, California",
    es: "Infecciones que viajan por el aire, California",
  },
  online: [NOT_READ],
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
      { article: "(a)(2)", text: CA_AIRBORNE.id },
    ],
    words: {
      en: "Clinics, medical offices, care homes and other health care in California. A dentist, or a specialist who doesn’t treat these illnesses, is out by meeting every condition the rule lists.",
      es: "Clínicas, consultorios, hogares de cuidado y otros servicios de salud en California. Un dentista, o un especialista que no trata estas enfermedades, queda fuera si cumple todas las condiciones de la norma.",
    },
  },
});
