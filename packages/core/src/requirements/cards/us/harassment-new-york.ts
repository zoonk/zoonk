import { type Requirement, type RequirementCondition } from "../../requirement-contract";
import { WHERE_THEY_WORK, WHO_TO_TURN_TO } from "./harassment-needs";
import { EEOC_TIME_LIMITS, NYC_COMPLAINTS, NY_MODEL_POLICY, NY_REPORT } from "./lesson-texts";
import { NEW_YORK, NEW_YORK_CITY } from "./places";
import { NYC_HARASSMENT_FAQ, NY_HARASSMENT_FAQ, NY_LABOR_201_G } from "./texts/new-york-work";

const RECEIPTS_START = "2027-02-18";

const law = (article: string) => ({ article, text: NY_LABOR_201_G.id });
const state = (article: string) => ({ article, text: NY_HARASSMENT_FAQ.id });
const city = (article: string) => ({ article, text: NYC_HARASSMENT_FAQ.id });

const inTheCity: RequirementCondition = {
  count: { min: 15, of: "peopleWithContractors" },
  places: [NEW_YORK_CITY],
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
      for: inTheCity,
      from: [city("question 11")],
      id: "retaliation",
      words: {
        en: "No punishing somebody who complains, with examples",
        es: "No castigar a quien denuncia, con ejemplos",
      },
    },
    {
      by: "lesson",
      for: inTheCity,
      from: [city("question 11")],
      id: "bystanders",
      words: {
        en: "How to step in when it happens to somebody else",
        es: "Cómo intervenir cuando le pasa a otra persona",
      },
    },
    {
      by: "lesson",
      for: inTheCity,
      from: [city("question 11")],
      id: "complain-here",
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
        en: "From each person, a signed and dated receipt for the policy and what the training says, on paper or on a screen, that confirms it came in their language",
        es: "De cada persona, un recibo firmado y con fecha de la política y de lo que dice la capacitación, en papel o en pantalla, que confirme que llegó en su idioma",
      },
    },
    {
      by: "company",
      for: { places: [NEW_YORK_CITY] },
      from: [city("questions 28, 31 and 33")],
      id: "city-poster",
      todo: { en: "Hang the city’s poster", es: "Colgar el cartel de la ciudad" },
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
  groups: [
    {
      again: [
        {
          from: [law("2(c)"), state("Training, question 2"), city("question 14")],
          kind: "says",
          months: 12,
        },
      ],
      first: [{ kind: "silent", read: [NY_LABOR_201_G.id] }],
      from: [law("2(c)"), state("Training, questions 1 and 6"), city("questions 1, 3 and 4")],
      holds: [{ kind: "notRead" }],
      id: "everybody",
      isEveryone: true,
      lasts: [{ kind: "silent", read: [NY_LABOR_201_G.id] }],
      reaches: [],
      starts: [{ kind: "notRead" }],
      who: { en: "Every employee, managers too", es: "Todo el personal, también quien supervisa" },
    },
  ],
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
    {
      covers: ["bystanders"],
      from: [{ article: "Model policy, Bystander Intervention", text: NY_MODEL_POLICY.id }],
      title: { en: "When you see it happen", es: "Cuando ves que pasa" },
    },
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
      { after: "training", for: inTheCity, from: [city("question 12")], kind: "says", years: 3 },
      {
        after: "training",
        from: [law("3(a), from February 18, 2027")],
        kind: "says",
        since: RECEIPTS_START,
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
          en: "From February 18, 2027, a signed and dated receipt of the written notice, kept for 6 years. New York City asks for a record of every training, a certificate or a signed receipt, kept for 3 years.",
          es: "Desde el 18 de febrero de 2027, un recibo del aviso escrito, firmado y con fecha, guardado 6 años. La ciudad de Nueva York pide un registro de cada capacitación, un certificado o un recibo firmado, guardado 3 años.",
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
    from: [law("2(c)"), state("Training, questions 1 and 6"), city("questions 1, 3 and 4")],
    words: {
      en: "Every employer in New York State, of any size. In New York City, with 15 or more people, contractors count too, and whoever works more than 80 hours in the year and at least 90 days takes it.",
      es: "Todas las empresas del estado de Nueva York, de cualquier tamaño. En la ciudad de Nueva York, con 15 personas o más, también cuentan los contratistas, y la toma quien trabaja más de 80 horas en el año y al menos 90 días.",
    },
  },
};
