import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { OSHA_BLOOD } from "./new-texts";

const source = (article: string) => ({ article, text: OSHA_BLOOD.id });

export const usBlood: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [source("(g)(2)(vii)(A) to (M)")],
      id: "course",
      words: {
        en: "How infections spread through blood, how to avoid it, the hepatitis B vaccine and what to do after a needle stick",
        es: "Cómo se contagian infecciones por la sangre, cómo evitarlo, la vacuna de la hepatitis B y qué hacer después de un pinchazo",
      },
    },
    {
      by: "person",
      from: [source("(g)(2)(vii)(N) and (viii)")],
      id: "questions",
      who: {
        en: "Somebody who knows the subject and your workplace",
        es: "Alguien que conoce el tema y tu lugar de trabajo",
      },
      words: {
        en: "Time to ask questions and get answers",
        es: "Tiempo para hacer preguntas y tener respuestas",
      },
    },
    {
      by: "company",
      everyMonths: 12,
      from: [source("(c)(1)(iv)")],
      id: "plan",
      todo: { en: "Review your written plan", es: "Revisar tu plan por escrito" },
      words: {
        en: "A written plan to avoid contact with blood, reviewed every year",
        es: "Un plan por escrito para evitar el contacto con sangre, revisado cada año",
      },
    },
  ],
  id: "us-blood",
  languages: ["es"],
  name: { en: "Blood and needles", es: "Sangre y agujas" },
  online: {
    from: [source("(g)(2)(vii)(N)")],
    words: {
      en: "In part. Somebody who knows the subject has to be there to answer questions.",
      es: "En parte. Alguien que conoce el tema tiene que estar para responder preguntas.",
    },
  },
  places: [{ country: "US" }],
  proof: {
    keep: [{ after: "training", from: [source("(h)(2)(ii)")], years: 3 }],
    shows: [
      {
        fields: [
          "content",
          "date",
          "instructorQualifications",
          "instructors",
          "jobTitle",
          "personName",
        ],
        from: [source("(h)(2)(i)")],
      },
    ],
    words: {
      en: "The date, what was taught, who taught it and why they could, and each person’s name and job. For 3 years.",
      es: "La fecha, lo que se enseñó, quién lo enseñó y su preparación, y el nombre y puesto de cada persona. Durante 3 años.",
    },
  },
  subject: "bloodAndNeedles",
  texts: [OSHA_BLOOD],
  when: {
    again: [{ from: [source("(g)(2)(iv)")], months: 12 }],
    first: [{ countedFrom: "newRole", days: 0, from: [source("(g)(2)(ii)")] }],
    onChange: [
      { from: [source("(g)(2)(v)")], words: { en: "The tasks change", es: "Cambian las tareas" } },
    ],
    words: {
      en: "Before starting a job with that risk, and every year.",
      es: "Antes de empezar un trabajo con ese riesgo, y cada año.",
    },
  },
  who: {
    conditions: [{ work: ["healthCare"] }],
    from: [source("(b) and (g)(2)(i)")],
    people: { en: "Whoever may touch blood at work", es: "Quien puede tocar sangre en el trabajo" },
    words: {
      en: "Every company where somebody’s job can put them in contact with blood, such as a clinic, a dentist or a lab.",
      es: "Toda empresa donde el trabajo de alguien puede ponerle en contacto con sangre, como una clínica, un dentista o un laboratorio.",
    },
  },
});
