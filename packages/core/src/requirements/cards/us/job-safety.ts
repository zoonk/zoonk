import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { CALIFORNIA, WASHINGTON_STATE } from "./places";
import { CA_SAFETY } from "./texts/california-work";
import { WA_SAFETY } from "./texts/washington";

type Group = LawWithoutCourse["groups"][number];

const FIRST: Group["first"] = [
  {
    countedFrom: "firstDay",
    for: { places: [CALIFORNIA] },
    from: [{ article: "(a)(7)", text: CA_SAFETY.id }],
    kind: "says",
    limits: [],
    words: {
      en: "When they’re hired, before any danger of the job.",
      es: "Al entrar, antes de cualquier peligro del puesto.",
    },
  },
  {
    countedFrom: "newRole",
    from: [{ article: "(2)", text: WA_SAFETY.id }],
    kind: "says",
    limits: [{ days: 0 }],
  },
];

const STARTS: Group["starts"] = [
  {
    for: { places: [CALIFORNIA] },
    from: [{ article: "(a)(7)", text: CA_SAFETY.id }],
    kind: "says",
    words: {
      en: "Somebody gets a new job, or something new and dangerous arrives or is found",
      es: "Alguien cambia de puesto, o llega o se descubre algo nuevo y peligroso",
    },
  },
  silent(WA_SAFETY),
];

export const usJobSafety: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [
        { article: "(a)(7)", text: CA_SAFETY.id },
        { article: "(1)", text: WA_SAFETY.id },
      ],
      id: "course",
      words: {
        en: "What’s dangerous in each person’s job, and how to work without getting hurt",
        es: "Qué es peligroso en el trabajo de cada persona, y cómo trabajar sin lastimarse",
      },
    },
    {
      by: "person",
      for: { places: [WASHINGTON_STATE] },
      from: [{ article: "(2)", text: WA_SAFETY.id }],
      id: "on-the-job",
      who: { en: "Somebody who knows the job", es: "Alguien que conoce el trabajo" },
      words: {
        en: "On the job, before starting it: forklifts, machine tools, toxic materials and power or gas lines",
        es: "En el puesto, antes de empezar: montacargas, máquinas herramienta, materiales tóxicos y sistemas de luz o gas",
      },
    },
    {
      by: "lesson",
      for: { groups: ["managers"], places: [CALIFORNIA] },
      from: [{ article: "(a)(7)(F)", text: CA_SAFETY.id }],
      id: "supervisors",
      words: {
        en: "What’s dangerous for the people they lead",
        es: "Qué es peligroso para la gente a su cargo",
      },
    },
    {
      by: "company",
      for: { places: [CALIFORNIA] },
      from: [
        { article: "(a)", text: CA_SAFETY.id },
        { article: "(a)(1)", text: CA_SAFETY.id },
      ],
      id: "program",
      todo: { en: "Write your safety program", es: "Escribir tu programa de seguridad" },
      words: {
        en: "A written safety program and somebody in charge of it",
        es: "Un programa de seguridad por escrito y alguien a cargo",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [
    {
      for: { places: [CALIFORNIA] },
      from: [{ article: "(a)", text: CA_SAFETY.id }],
      kind: "says",
      words: { en: "Your written safety program", es: "Tu programa de seguridad por escrito" },
    },
    NOT_READ,
  ],
  cost: [NOT_READ],
  groups: [
    {
      again: [silent(CA_SAFETY, WA_SAFETY)],
      first: FIRST,
      from: [
        { article: "(a)(7)", text: CA_SAFETY.id },
        { article: "(1)", text: WA_SAFETY.id },
      ],
      holds: [NOT_READ],
      id: "everybody",
      isEveryone: true,
      lasts: [silent(CA_SAFETY, WA_SAFETY)],
      starts: STARTS,
      who: { en: "Everybody", es: "Todo el personal" },
    },
    {
      again: [silent(CA_SAFETY)],
      first: FIRST,
      from: [{ article: "(a)(7)(F)", text: CA_SAFETY.id }],
      holds: [NOT_READ],
      id: "managers",
      lasts: [silent(CA_SAFETY)],
      leads: true,
      places: [CALIFORNIA],
      starts: STARTS,
      who: { en: "Whoever leads people", es: "Quien tiene gente a cargo" },
    },
  ],
  id: "us-job-safety",
  inPlace: [
    {
      name: { en: "Safety in each job, California", es: "Seguridad en cada puesto, California" },
      place: CALIFORNIA,
      who: { en: "Every company, offices too.", es: "Toda empresa, también las oficinas." },
    },
    {
      name: {
        en: "Safety in each job, Washington State",
        es: "Seguridad en cada puesto, estado de Washington",
      },
      place: WASHINGTON_STATE,
      who: { en: "Every company, offices too.", es: "Toda empresa, también las oficinas." },
    },
  ],
  languages: ["es"],
  name: {
    en: "Safety in each job, California and Washington State",
    es: "Seguridad en cada puesto, California y estado de Washington",
  },
  online: [silent(CA_SAFETY, WA_SAFETY)],
  places: [CALIFORNIA, WASHINGTON_STATE],
  proof: {
    keepFor: [
      {
        after: "training",
        for: { places: [CALIFORNIA] },
        from: [{ article: "(b)(2)", text: CA_SAFETY.id }],
        kind: "says",
        words: {
          en: "Whoever leaves before a year may take it with them",
          es: "Quien se va antes de un año puede llevárselo",
        },
        years: 1,
      },
      silent(WA_SAFETY),
    ],
    keeps: [
      {
        fields: ["content", "date", "instructors", "personName"],
        for: { places: [CALIFORNIA] },
        from: [{ article: "(b)(2)", text: CA_SAFETY.id }],
        kind: "says",
        words: {
          en: "Each person’s name, the dates, the kind of training and who gave it. With fewer than 10 people, a list of what each was told can do.",
          es: "El nombre de cada persona, las fechas, el tipo de capacitación y quién la dio. Con menos de 10 personas puede bastar una lista de lo que se le dijo a cada una.",
        },
      },
      silent(WA_SAFETY),
    ],
  },
  subject: "jobSafety",
  texts: [CA_SAFETY, WA_SAFETY],
  who: {
    from: [
      { article: "(a)", text: CA_SAFETY.id },
      { article: "(1)", text: WA_SAFETY.id },
    ],
    words: {
      en: "Every company in California and in Washington State, offices too.",
      es: "Toda empresa de California y del estado de Washington, también las oficinas.",
    },
  },
});
