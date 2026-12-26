import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ } from "../unsaid";
import { CALIFORNIA } from "./places";
import { CA_HEALTH_VIOLENCE } from "./texts/california-work";

const source = (article: string) => ({ article, text: CA_HEALTH_VIOLENCE.id });

/** For everybody there, whatever else their job asks. */
const NEW_DANGER: LawWithoutCourse["groups"][number]["starts"] = [
  {
    from: [source("(f)(1)")],
    kind: "says",
    words: {
      en: "Somebody gets work there that they weren’t trained for",
      es: "Alguien recibe allí un trabajo para el que no se capacitó",
    },
  },
  {
    from: [source("(f)(1)(B)")],
    kind: "says",
    words: {
      en: "There’s new equipment, a new way of working, or a danger nobody had seen",
      es: "Hay equipo nuevo, una forma nueva de trabajar, o un peligro que nadie había visto",
    },
  },
];

export const usHealthViolenceCalifornia: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [source("(f)(1)(A)")],
      id: "course",
      words: {
        en: "Seeing violence coming, calming it down, getting help and staying unhurt",
        es: "Ver venir la violencia, calmarla, pedir ayuda y no salir lastimado",
      },
    },
    {
      by: "person",
      from: [source("(f)(1)(A)"), source("(f)(1)(A)8")],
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
      from: [source("(f)(3)"), source("(f)(3)(I)")],
      id: "responders",
      who: {
        en: "Somebody who trains your team in it",
        es: "Alguien que entrena a tu equipo en eso",
      },
      words: {
        en: "Calming and holding somebody safely, practiced with the people they work with, and talked over after",
        es: "Calmar y contener a alguien sin riesgo, practicado con la gente con quien trabajan, y conversado después",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [
    {
      from: [source("(f)(1)(A)")],
      kind: "says",
      words: { en: "Your plan against violence", es: "Tu plan contra la violencia" },
    },
  ],
  cost: [NOT_READ],
  groups: [
    {
      again: [NOT_READ],
      first: [
        { countedFrom: "firstDay", from: [source("(f)(1)")], kind: "says", limits: [{ days: 0 }] },
      ],
      from: [source("(f)(1)")],
      holds: [NOT_READ],
      id: "everybody",
      isEveryone: true,
      lasts: [NOT_READ],
      starts: NEW_DANGER,
      who: { en: "Everybody who works there", es: "Toda persona que trabaja allí" },
    },
    {
      again: [{ from: [source("(f)(2)")], kind: "says", months: 12 }],
      first: [
        { countedFrom: "firstDay", from: [source("(f)(1)")], kind: "says", limits: [{ days: 0 }] },
      ],
      from: [source("(f)(2)")],
      holds: [NOT_READ],
      id: "with-patients",
      lasts: [NOT_READ],
      starts: NEW_DANGER,
      who: {
        en: "Whoever is in contact with patients, and whoever leads them",
        es: "Quien está en contacto con pacientes, y quien supervisa a esa gente",
      },
    },
    {
      again: [{ from: [source("(f)(3)")], kind: "says", months: 12 }],
      first: [
        { countedFrom: "newRole", from: [source("(f)(3)")], kind: "says", limits: [{ days: 0 }] },
      ],
      from: [source("(f)(3)")],
      holds: [NOT_READ],
      id: "responders",
      lasts: [NOT_READ],
      starts: NEW_DANGER,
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
      from: [source("(f)(1)(C)")],
      kind: "says",
      words: {
        en: "The lessons, yes, if somebody who knows your plan answers questions within 1 working day. Practice is in person.",
        es: "Las lecciones, sí, si alguien que conoce tu plan responde las preguntas en 1 día hábil. La práctica es en persona.",
      },
    },
  ],
  places: [CALIFORNIA],
  proof: {
    keepFor: [{ after: "training", from: [source("(h)(2)")], kind: "says", years: 1 }],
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
        from: [source("(h)(2)")],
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
    from: [source("(a)(1)")],
    line: [
      {
        words: {
          en: "Hospitals, nursing homes, home care and drug treatment. Not an ordinary clinic",
          es: "Hospitales, residencias, atención en casa y tratamiento de adicciones. No una clínica común",
        },
      },
    ],
    words: {
      en: "Hospitals, nursing homes and other places where patients stay overnight, care in people’s homes, driving patients, drug treatment, and care for people in jail, in California. An ordinary clinic isn’t one of them.",
      es: "Hospitales, hogares de ancianos y otros lugares donde los pacientes pasan la noche, cuidado a domicilio, traslado de pacientes, tratamiento de adicciones y atención a personas en la cárcel, en California. Una clínica común no lo es.",
    },
  },
  work: ["healthCare", "shelterOrJail"],
});
