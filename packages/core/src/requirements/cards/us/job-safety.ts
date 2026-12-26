import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { CA_SAFETY, WA_SAFETY } from "./new-texts";
import { CALIFORNIA, WASHINGTON_STATE } from "./places";

const source = (article: string) => ({ article, text: CA_SAFETY.id });
const washington = (article: string) => ({ article, text: WA_SAFETY.id });
const inCalifornia = { places: [CALIFORNIA] };

export const usJobSafety: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [source("(a)(7)"), washington("(1) and (2)")],
      id: "course",
      words: {
        en: "What’s dangerous in each person’s job, and how to work without getting hurt",
        es: "Qué es peligroso en el trabajo de cada persona, y cómo trabajar sin lastimarse",
      },
    },
    {
      by: "company",
      for: inCalifornia,
      from: [source("(a)")],
      id: "program",
      todo: { en: "Write your safety program", es: "Escribir tu programa de seguridad" },
      words: {
        en: "In California, a written safety program and somebody in charge of it",
        es: "En California, un programa de seguridad por escrito y alguien a cargo",
      },
    },
  ],
  id: "us-job-safety",
  languages: ["es"],
  name: {
    en: "Safety in each job, California and Washington State",
    es: "Seguridad en cada puesto, California y estado de Washington",
  },
  places: [CALIFORNIA, WASHINGTON_STATE],
  proof: {
    keep: [{ after: "training", for: inCalifornia, from: [source("(b)(2)")], years: 1 }],
    shows: [
      {
        fields: ["content", "date", "instructors", "personName"],
        for: inCalifornia,
        from: [source("(b)(2)")],
      },
    ],
    words: {
      en: "In California, each person’s name, the date, the kind of training and who gave it, for a year. A company with fewer than 10 people may keep less.",
      es: "En California, el nombre de cada persona, la fecha, el tipo de capacitación y quién la dio, durante un año. Una empresa con menos de 10 personas puede guardar menos.",
    },
  },
  subject: "jobSafety",
  texts: [CA_SAFETY, WA_SAFETY],
  when: {
    first: [{ countedFrom: "newRole", days: 0, from: [source("(a)(7)(B)"), washington("(2)")] }],
    onChange: [
      {
        from: [source("(a)(7)(C) to (E)")],
        words: {
          en: "Somebody gets a new job, or something new and dangerous arrives",
          es: "Alguien cambia de puesto, o llega algo nuevo y peligroso",
        },
      },
    ],
    words: {
      en: "Before starting a job, and when the job or its dangers change.",
      es: "Antes de empezar en un puesto, y cuando cambia el puesto o sus peligros.",
    },
  },
  who: {
    conditions: [],
    from: [source("(a)(7)"), washington("(1)")],
    people: { en: "Everybody, managers too", es: "Todo el personal, también quien supervisa" },
    words: {
      en: "Every company in California and in Washington State, offices too.",
      es: "Toda empresa de California y del estado de Washington, también las oficinas.",
    },
  },
});
