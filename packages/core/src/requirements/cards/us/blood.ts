import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { CA_BLOOD } from "./texts/california-work";
import { OSHA_BLOOD } from "./texts/osha";

const source = (article: string) => ({ article, text: OSHA_BLOOD.id });

export const usBlood: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [source("(g)(2)(vii)")],
      id: "course",
      words: {
        en: "How infections spread through blood, how to avoid it, the hepatitis B vaccine and what to do after a needle stick",
        es: "Cómo se contagian infecciones por la sangre, cómo evitarlo, la vacuna de la hepatitis B y qué hacer después de un pinchazo",
      },
    },
    {
      by: "person",
      from: [source("(g)(2)(vii)(N)"), source("(g)(2)(viii)")],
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
      from: [source("(g)(2)(i)")],
      id: "paid-time",
      todo: { en: "Give it in work hours, for free", es: "Darla en horario de trabajo, sin costo" },
      words: {
        en: "The training during working hours, at no cost to the person",
        es: "La capacitación en horario de trabajo, sin costo para la persona",
      },
    },
    {
      by: "company",
      everyMonths: 12,
      from: [source("(c)(1)(iv)")],
      id: "plan",
      todo: { en: "Review your written plan", es: "Revisar tu plan por escrito" },
      words: {
        en: "A written plan to avoid contact with blood and other material that can infect, reviewed every year",
        es: "Un plan por escrito para evitar el contacto con sangre y otro material que puede contagiar, revisado cada año",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ from: [source("(g)(2)(ii)")], kind: "says", months: 12 }],
      first: [
        {
          countedFrom: "newRole",
          from: [source("(g)(2)(ii)")],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [source("(b)"), source("(g)(2)(i)")],
      holds: [{ kind: "notRead" }],
      id: "exposed",
      lasts: [{ kind: "notRead" }],
      starts: [
        {
          from: [source("(g)(2)(v)"), { article: "(g)(2)(E)", text: CA_BLOOD.id }],
          kind: "says",
          words: {
            en: "The tasks change, or the way of doing one, and with it what somebody may be exposed to",
            es: "Cambian las tareas, o la forma de hacer una, y con eso a qué puede exponerse alguien",
          },
        },
      ],
      who: {
        en: "Whoever may touch blood at work, or anything else from a body that can infect",
        es: "Quien puede tocar sangre en el trabajo, u otra cosa del cuerpo que puede contagiar",
      },
    },
  ],
  id: "us-blood",
  languages: ["es"],
  name: { en: "Blood and needles", es: "Sangre y agujas" },
  online: [
    {
      from: [source("(g)(2)(vii)(N)")],
      kind: "says",
      words: {
        en: "In part. Somebody who knows the subject has to be there to answer questions.",
        es: "En parte. Alguien que conoce el tema tiene que estar para responder preguntas.",
      },
    },
  ],
  places: [{ country: "US" }],
  proof: {
    keepFor: [{ after: "training", from: [source("(h)(2)(ii)")], kind: "says", years: 3 }],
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
        from: [source("(h)(2)(i)")],
        kind: "says",
        words: {
          en: "The date, what was taught, who taught it and why they could, and each person’s name and job.",
          es: "La fecha, lo que se enseñó, quién lo enseñó y su preparación, y el nombre y puesto de cada persona.",
        },
      },
    ],
  },
  subject: "bloodAndNeedles",
  texts: [OSHA_BLOOD, CA_BLOOD],
  who: {
    from: [source("(b)"), source("(g)(2)(i)")],
    words: {
      en: "Every company where somebody’s job can put them in contact with blood, or anything else from a body that can infect, such as a clinic, a dentist or a lab, or whoever cleans it up or gives first aid as part of the job.",
      es: "Toda empresa donde el trabajo de alguien puede ponerle en contacto con sangre, u otra cosa del cuerpo que puede contagiar, como una clínica, un dentista o un laboratorio, o quien la limpia o da primeros auxilios como parte del trabajo.",
    },
  },
  work: ["bloodOrGerms"],
});
