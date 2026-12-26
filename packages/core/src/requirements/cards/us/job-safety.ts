import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { CALIFORNIA, WASHINGTON_STATE } from "./places";
import { CA_SAFETY } from "./texts/california-work";
import { WA_SAFETY } from "./texts/washington";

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
        en: "A written safety program and somebody in charge of it",
        es: "Un programa de seguridad por escrito y alguien a cargo",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "notRead" }],
      first: [
        {
          countedFrom: "newRole",
          from: [source("(a)(7)(B)"), washington("(2)")],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [source("(a)(7)"), washington("(1)")],
      holds: [{ kind: "notRead" }],
      id: "everybody",
      isEveryone: true,
      lasts: [{ kind: "notRead" }],
      reaches: [],
      starts: [
        {
          from: [source("(a)(7)(C) to (E)")],
          kind: "says",
          words: {
            en: "Somebody gets a new job, or something new and dangerous arrives",
            es: "Alguien cambia de puesto, o llega algo nuevo y peligroso",
          },
        },
      ],
      who: { en: "Everybody, managers too", es: "Todo el personal, también quien supervisa" },
    },
  ],
  id: "us-job-safety",
  languages: ["es"],
  name: {
    en: "Safety in each job, California and Washington State",
    es: "Seguridad en cada puesto, California y estado de Washington",
  },
  online: [{ kind: "notRead" }],
  places: [CALIFORNIA, WASHINGTON_STATE],
  proof: {
    keepFor: [
      { after: "training", for: inCalifornia, from: [source("(b)(2)")], kind: "says", years: 1 },
      { kind: "notRead" },
    ],
    keeps: [
      {
        fields: ["content", "date", "instructors", "personName"],
        for: inCalifornia,
        from: [source("(b)(2)")],
        kind: "says",
        words: {
          en: "In California, each person’s name, the date, the kind of training and who gave it, for a year. A company with fewer than 10 people may keep less.",
          es: "En California, el nombre de cada persona, la fecha, el tipo de capacitación y quién la dio, durante un año. Una empresa con menos de 10 personas puede guardar menos.",
        },
      },
      { kind: "notRead" },
    ],
  },
  subject: "jobSafety",
  texts: [CA_SAFETY, WA_SAFETY],
  who: {
    from: [source("(a)(7)"), washington("(1)")],
    words: {
      en: "Every company in California and in Washington State, offices too.",
      es: "Toda empresa de California y del estado de Washington, también las oficinas.",
    },
  },
});
