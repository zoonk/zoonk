import { type Requirement } from "../../requirement-contract";
import { WHERE_THEY_WORK, WHO_TO_TURN_TO } from "./harassment-needs";
import { newYorkHarassmentGroups } from "./harassment-new-york-groups";
import { EEOC_TIME_LIMITS, NYC_COMPLAINTS, NY_MODEL_POLICY, NY_REPORT } from "./lesson-texts";
import { NEW_YORK, NEW_YORK_CITY } from "./places";
import { NYC_HARASSMENT_FAQ, NY_HARASSMENT_FAQ, NY_LABOR_201_G } from "./texts/new-york-work";

const RECEIPTS_START = "2027-02-18";

const law = (article: string) => ({ article, text: NY_LABOR_201_G.id });
const state = (article: string) => ({ article, text: NY_HARASSMENT_FAQ.id });
const city = (article: string) => ({ article, text: NYC_HARASSMENT_FAQ.id });

const IN_THE_CITY = {
  en: "In New York City, with 15 people, contractors too, or one domestic worker at any time last year",
  es: "En la ciudad de Nueva York, con 15 personas, también contratistas, o una persona trabajadora del hogar en algún momento del año pasado",
};

export const usHarassmentNewYork: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [law("2(a)(i)"), city("question 11")],
      id: "what-it-is",
      words: { en: "What sexual harassment is", es: "Qué es el acoso sexual" },
    },
    {
      by: "lesson",
      from: [law("2(a)(ii)"), city("question 11")],
      id: "examples",
      words: { en: "Examples of what isn’t allowed", es: "Ejemplos de lo que no está permitido" },
    },
    {
      by: "lesson",
      from: [law("2(a)(iii)"), city("question 11")],
      id: "laws",
      words: {
        en: "The federal, state and local laws, and what a victim can get",
        es: "Las leyes federales, estatales y locales, y lo que puede obtener una víctima",
      },
    },
    {
      by: "lesson",
      from: [law("2(a)(iv)"), city("question 11")],
      id: "where-to-complain",
      words: {
        en: "Everybody’s rights, and every place to complain",
        es: "Los derechos de cada persona y todos los lugares donde denunciar",
      },
    },
    {
      by: "lesson",
      from: [law("2(b)"), state("Training, question 11"), city("question 11")],
      id: "managers",
      words: {
        en: "What managers must do, and what they can’t",
        es: "Lo que debe hacer quien supervisa, y lo que no puede hacer",
      },
    },
    {
      by: "lesson",
      from: [city("question 11"), city("questions 1, 3 and 4")],
      id: "retaliation",
      when: IN_THE_CITY,
      words: {
        en: "No punishing somebody who complains, with examples",
        es: "No castigar a quien denuncia, con ejemplos",
      },
    },
    {
      by: "lesson",
      from: [city("question 11"), city("questions 1, 3 and 4")],
      id: "bystanders",
      when: IN_THE_CITY,
      words: {
        en: "How to step in when it happens to somebody else",
        es: "Cómo intervenir cuando le pasa a otra persona",
      },
    },
    {
      by: "lesson",
      from: [city("question 11"), city("questions 1, 3 and 4")],
      id: "complain-here",
      when: IN_THE_CITY,
      words: {
        en: "How to complain inside your company",
        es: "Cómo denunciar dentro de tu empresa",
      },
    },
    {
      by: "company",
      from: [law("1(a) and 1(b)")],
      id: "policy",
      keptAs: "part",
      todo: { en: "Write your policy", es: "Escribir tu política" },
      words: {
        en: "Your written policy, with a complaint form and how you investigate",
        es: "Tu política por escrito, con un formulario de denuncia y cómo investigas",
      },
    },
    {
      by: "company",
      everyMonths: 12,
      from: [law("2-a(a) and 2-a(c)"), state("Languages, question 2")],
      id: "written-notice",
      todo: {
        en: "Give the policy in writing every year",
        es: "Dar la política por escrito cada año",
      },
      words: {
        en: "The policy and what the training says, in writing, at hiring and every year: in English and in the person’s main language, when the state has a template in it",
        es: "La política y lo que dice la capacitación, por escrito, al contratar y cada año: en inglés y en el idioma principal de la persona, cuando el estado tiene un modelo en ese idioma",
      },
    },
    {
      by: "company",
      from: [law("3(a), from February 18, 2027")],
      id: "receipt",
      since: RECEIPTS_START,
      todo: {
        en: "Keep a signed receipt for the training too",
        es: "Guardar también un recibo firmado de la capacitación",
      },
      words: {
        en: "From each person, a signed and dated receipt for the policy and what the training says, on paper or on a screen. It says their main language, and that it came in it, or in English when the state has none",
        es: "De cada persona, un recibo firmado y con fecha de la política y de lo que dice la capacitación, en papel o en pantalla. Dice cuál es su idioma principal, y que llegó en él, o en inglés cuando el estado no lo tiene",
      },
    },
    {
      by: "company",
      from: [city("questions 28, 31 and 33")],
      id: "city-poster",
      todo: { en: "Hang the city’s poster", es: "Colgar el cartel de la ciudad" },
      when: { en: "In New York City", es: "En la ciudad de Nueva York" },
      words: {
        en: "The city’s poster in English and Spanish, and its fact sheet for everybody you hire",
        es: "El cartel de la ciudad en inglés y español, y su hoja informativa para cada persona que contratas",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "law",
  before: [
    {
      from: [law("2-a(a) and 2-a(c)")],
      kind: "says",
      need: "policy",
      words: { en: "Your policy on sexual harassment", es: "Tu política sobre acoso sexual" },
    },
  ],
  changes: [
    {
      from: [law("3(a) and 3(b), from February 18, 2027")],
      inLessons: false,
      means: {
        en: "Each year, every person signs and dates a receipt for your harassment policy and what the training says, and confirms it came in their language.",
        es: "Cada año, cada persona firma con fecha un recibo de tu política sobre acoso y de lo que dice la capacitación, y confirma que llegó en su idioma.",
      },
      since: RECEIPTS_START,
      weDo: {
        en: "People sign your policy here. We keep the day and its language.",
        es: "Tu gente firma tu política aquí. Guardamos el día y el idioma.",
      },
      words: {
        en: "From February 18, 2027, everybody signs that they got your policy",
        es: "Desde el 18 de febrero de 2027, cada persona firma que recibió tu política",
      },
    },
  ],
  check: [],
  cost: [{ kind: "notRead" }],
  groups: newYorkHarassmentGroups,
  id: "us-harassment-new-york",
  languages: ["es"],
  lessons: [
    {
      covers: ["what-it-is"],
      title: { en: "What harassment is, and what it isn’t", es: "Qué es acoso y qué no lo es" },
    },
    {
      covers: ["examples"],
      title: {
        en: "Jokes, messages and after-work drinks",
        es: "Bromas, mensajes y salidas después del trabajo",
      },
    },
    {
      covers: ["laws", "retaliation"],
      title: { en: "The law is on your side", es: "La ley está de tu lado" },
    },
    {
      covers: ["where-to-complain", "complain-here", "policy", "written-notice"],
      from: [
        { article: "phone and deadline", text: NY_REPORT.id },
        { article: "how to report", text: NYC_COMPLAINTS.id },
        { article: "300 days", text: EEOC_TIME_LIMITS.id },
      ],
      title: { en: "Where to go for help", es: "Dónde pedir ayuda" },
    },
    { covers: ["bystanders"], title: { en: "When you see it happen", es: "Cuando ves que pasa" } },
    { covers: ["managers"], title: { en: "If you lead people", es: "Si tienes gente a cargo" } },
  ],
  name: {
    en: "Sexual harassment at work, New\u00A0York",
    es: "Acoso sexual en el trabajo, Nueva\u00A0York",
  },
  needs: [
    {
      id: "policy",
      template: { article: "Model policy", text: NY_MODEL_POLICY.id },
      without: {
        from: [law("2-a(a)")],
        words: {
          en: "New York wants each person to get it in writing when they start, and again at each yearly training.",
          es: "Nueva York pide que cada persona la reciba por escrito al empezar, y otra vez en cada capacitación anual.",
        },
      },
      words: { en: "Your policy on sexual harassment", es: "Tu política sobre acoso sexual" },
    },
    {
      id: "reportingChannel",
      words: { en: "How people complain, and the form", es: "Cómo se denuncia, y el formulario" },
    },
    WHO_TO_TURN_TO,
    WHERE_THEY_WORK,
  ],
  notice: [{ days: 7, from: [law("3(b), from February 18, 2027")], since: RECEIPTS_START }],
  offeredIn: [{ from: [state("Languages, question 2")], languages: ["en", "personsOwn"] }],
  online: [
    {
      from: [law("2(a)"), state("Training, questions 8 and 9")],
      kind: "says",
      words: {
        en: "Yes, as long as people take part: questions to answer, or a way to ask one. Watching a video isn’t enough.",
        es: "Sí, siempre que la gente participe: preguntas que responder o una forma de hacerlas. Ver un video no basta.",
      },
    },
  ],
  places: [NEW_YORK],
  proof: {
    keepFor: [
      {
        after: "training",
        from: [city("question 12"), city("questions 1, 3 and 4")],
        kind: "says",
        when: IN_THE_CITY,
        words: { en: "The record of the training", es: "El registro de la capacitación" },
        years: 3,
      },
      {
        after: "training",
        from: [law("3(a), from February 18, 2027")],
        kind: "says",
        since: RECEIPTS_START,
        words: { en: "The receipt", es: "El recibo" },
        years: 6,
      },
    ],
    keeps: [
      {
        fields: ["date", "personSignature", "primaryLanguage"],
        from: [law("3(a), from February 18, 2027")],
        kind: "says",
        since: RECEIPTS_START,
        words: {
          en: "From February 18, 2027, a signed and dated receipt of the written notice. New York City asks for a record of every training: a certificate or a signed receipt.",
          es: "Desde el 18 de febrero de 2027, un recibo del aviso escrito, firmado y con fecha. La ciudad de Nueva York pide un registro de cada capacitación: un certificado o un recibo firmado.",
        },
      },
    ],
  },
  subject: "harassment",
  texts: [
    NY_LABOR_201_G,
    NY_HARASSMENT_FAQ,
    NYC_HARASSMENT_FAQ,
    NY_MODEL_POLICY,
    NY_REPORT,
    NYC_COMPLAINTS,
    EEOC_TIME_LIMITS,
  ],
  who: {
    cities: [
      {
        from: [city("questions 1, 3 and 4")],
        name: {
          en: "Sexual harassment at work, New York City",
          es: "Acoso sexual en el trabajo, ciudad de Nueva York",
        },
        place: NEW_YORK_CITY,
        words: {
          en: "With 15 people, contractors too, or one domestic worker at any time last year",
          es: "Con 15 personas, también contratistas, o una persona trabajadora del hogar en algún momento del año pasado",
        },
      },
    ],
    from: [law("2(c)"), state("Training, questions 1 and 6"), city("questions 1, 3 and 4")],
    words: {
      en: "Every employer in New York State, of any size. New York City asks for more from whoever had 15 people or more, contractors too, or one domestic worker at any time last year, and trains whoever works more than 80 hours in the year and at least 90 days.",
      es: "Todas las empresas del estado de Nueva York, de cualquier tamaño. La ciudad de Nueva York pide más a quien tuvo 15 personas o más, contratistas incluidos, o una persona trabajadora del hogar en algún momento del año pasado, y capacita a quien trabaja más de 80 horas en el año y al menos 90 días.",
    },
  },
};
