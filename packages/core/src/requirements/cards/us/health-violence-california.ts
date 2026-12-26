import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ } from "../unsaid";
import { CALIFORNIA } from "./places";
import { CA_HEALTH_VIOLENCE } from "./texts/california-work";

const RUNS: LawWithoutCourse["groups"][number]["reaches"] = [
  { does: ["healthCare"], is: { hospitalOrHomeCare: true } },
];

export const usHealthViolenceCalifornia: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "(f)(1)(A)", text: CA_HEALTH_VIOLENCE.id }],
      id: "course",
      words: {
        en: "Seeing violence coming, calming it down, getting help and staying unhurt",
        es: "Ver venir la violencia, calmarla, pedir ayuda y no salir lastimado",
      },
    },
    {
      by: "person",
      from: [
        { article: "(f)(1)(A)", text: CA_HEALTH_VIOLENCE.id },
        { article: "(f)(1)(A)8", text: CA_HEALTH_VIOLENCE.id },
      ],
      id: "plan",
      who: { en: "Somebody who knows your plan", es: "Alguien que conoce tu plan" },
      words: {
        en: "Your own plan, with time for questions",
        es: "Tu propio plan, con tiempo para preguntas",
      },
    },
    {
      by: "person",
      for: { groups: ["responders"] },
      from: [{ article: "(f)(3)", text: CA_HEALTH_VIOLENCE.id }],
      id: "responders",
      who: { en: "Somebody who knows your plan", es: "Alguien que conoce tu plan" },
      words: {
        en: "More for whoever answers alarms or holds somebody back, before they do",
        es: "Más para quien responde a alarmas o contiene a alguien, antes de hacerlo",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [
    {
      from: [{ article: "(f)(1)(A)", text: CA_HEALTH_VIOLENCE.id }],
      kind: "says",
      words: { en: "Your plan against violence", es: "Tu plan contra la violencia" },
    },
  ],
  cost: [NOT_READ],
  groups: [
    {
      again: [NOT_READ],
      first: [
        {
          countedFrom: "firstDay",
          from: [{ article: "(f)(1)", text: CA_HEALTH_VIOLENCE.id }],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [{ article: "(f)(1)", text: CA_HEALTH_VIOLENCE.id }],
      holds: [NOT_READ],
      id: "everybody",
      isEveryone: true,
      lasts: [NOT_READ],
      reaches: RUNS,
      starts: [NOT_READ],
      who: { en: "Everybody who works there", es: "Toda persona que trabaja allí" },
    },
    {
      again: [
        { from: [{ article: "(f)(2)", text: CA_HEALTH_VIOLENCE.id }], kind: "says", months: 12 },
      ],
      first: [
        {
          countedFrom: "firstDay",
          from: [{ article: "(f)(1)", text: CA_HEALTH_VIOLENCE.id }],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [{ article: "(f)(2)", text: CA_HEALTH_VIOLENCE.id }],
      holds: [NOT_READ],
      id: "with-patients",
      lasts: [NOT_READ],
      reaches: RUNS,
      starts: [NOT_READ],
      who: {
        en: "Whoever is in contact with patients, and whoever leads them",
        es: "Quien está en contacto con pacientes, y quien supervisa a esa gente",
      },
    },
    {
      again: [NOT_READ],
      first: [
        {
          countedFrom: "newRole",
          from: [{ article: "(f)(3)", text: CA_HEALTH_VIOLENCE.id }],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [{ article: "(f)(3)", text: CA_HEALTH_VIOLENCE.id }],
      holds: [NOT_READ],
      id: "responders",
      lasts: [NOT_READ],
      reaches: RUNS,
      starts: [NOT_READ],
      who: {
        en: "Whoever answers alarms or holds somebody back",
        es: "Quien responde a alarmas o contiene a alguien",
      },
    },
  ],
  id: "us-health-violence-california",
  languages: ["es"],
  name: {
    en: "Violence in hospitals and home care, California",
    es: "Violencia en hospitales y cuidado a domicilio, California",
  },
  online: [
    {
      from: [{ article: "(f)(1)(A)8", text: CA_HEALTH_VIOLENCE.id }],
      kind: "says",
      words: {
        en: "The lessons, yes. People also get their questions answered by somebody who knows your plan.",
        es: "Las lecciones, sí. La gente también recibe respuestas de alguien que conoce tu plan.",
      },
    },
  ],
  places: [CALIFORNIA],
  proof: {
    keepFor: [
      {
        after: "training",
        from: [{ article: "(h)(2)", text: CA_HEALTH_VIOLENCE.id }],
        kind: "says",
        years: 1,
      },
    ],
    keeps: [
      {
        fields: [
          "date",
          "content",
          "instructors",
          "instructorQualifications",
          "personName",
          "jobTitle",
        ],
        from: [{ article: "(h)(2)", text: CA_HEALTH_VIOLENCE.id }],
        kind: "says",
        words: {
          en: "The dates, what was taught, who taught it and why they can, and the name and job of each person.",
          es: "Las fechas, lo que se enseñó, quién enseñó y con qué preparación, y el nombre y puesto de cada persona.",
        },
      },
    ],
  },
  subject: "healthViolence",
  texts: [CA_HEALTH_VIOLENCE],
  who: {
    from: [{ article: "(a)(1)", text: CA_HEALTH_VIOLENCE.id }],
    words: {
      en: "Hospitals, nursing homes and other places where patients stay overnight, care in people’s homes, ambulances and drug treatment in California. An ordinary clinic isn’t one of them.",
      es: "Hospitales, hogares de ancianos y otros lugares donde los pacientes pasan la noche, cuidado a domicilio, ambulancias y tratamiento de adicciones en California. Una clínica común no lo es.",
    },
  },
});
