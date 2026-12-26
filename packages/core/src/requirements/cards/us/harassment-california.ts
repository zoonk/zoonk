import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { CA_HARASSMENT, CA_HARASSMENT_COURSES } from "./new-texts";
import { CALIFORNIA } from "./places";

const source = (article: string) => ({ article, text: CA_HARASSMENT.id });
const leads = { roles: ["manager" as const] };

export const usHarassmentCalifornia: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [source("(a)(1)")],
      id: "everybody",
      minutes: 60,
      words: {
        en: "Training on sexual harassment where people answer and take part",
        es: "Capacitación sobre acoso sexual en la que la gente responde y participa",
      },
    },
    {
      by: "lesson",
      for: leads,
      from: [source("(a)(1)")],
      id: "managers",
      minutes: 120,
      words: {
        en: "A longer one for whoever leads people",
        es: "Una más larga para quien tiene gente a cargo",
      },
    },
  ],
  id: "us-harassment-california",
  languages: ["es"],
  name: { en: "Harassment at work, California", es: "Acoso en el trabajo, California" },
  online: {
    from: [
      source("(i) and (k)"),
      { article: "The state’s own courses", text: CA_HARASSMENT_COURSES.id },
    ],
    words: {
      en: "Yes, when it asks questions along the way. The state has free courses of its own, in English, Spanish and other languages.",
      es: "Sí, si hace preguntas en el camino. El estado tiene cursos gratuitos, en español, inglés y otros idiomas.",
    },
  },
  places: [CALIFORNIA],
  proof: {
    words: {
      en: "The law we read names no document, and the state’s own rules may. Keep the certificate, or the date, what was taught and who took it.",
      es: "La ley que leímos no nombra un documento, y las reglas del estado pueden pedirlo. Guarda el certificado, o la fecha, lo que se enseñó y quién participó.",
    },
  },
  subject: "harassment",
  texts: [CA_HARASSMENT, CA_HARASSMENT_COURSES],
  time: {
    minimum: [
      { for: leads, from: [source("(a)(1)")], minutes: 120 },
      { from: [source("(a)(1)")], minutes: 60 },
    ],
    words: {
      en: "1 hour, and 2 for whoever leads people.",
      es: "1 hora, y 2 para quien tiene gente a cargo.",
    },
  },
  when: {
    again: [{ from: [source("(a)(1)")], months: 24 }],
    first: [{ countedFrom: "firstDay", days: 181, from: [source("(a)(1)")] }],
    words: {
      en: "Within 6 months of the first day, or of starting to lead people, and every 2 years. Whoever is hired for less than 6 months takes it within 30 days or 100 hours of work.",
      es: "En los 6 meses después del primer día, o de empezar a tener gente a cargo, y cada 2 años. Quien entra por menos de 6 meses la toma en 30 días o 100 horas de trabajo.",
    },
  },
  who: {
    conditions: [{ people: { at: "company", min: 5 } }],
    from: [source("(a)(1), (f) and (h)")],
    people: { en: "Everybody, managers too", es: "Todo el personal, también quien supervisa" },
    words: {
      en: "Every company with 5 people or more, counting the contractors it regularly works with.",
      es: "Toda empresa con 5 personas o más, contando a los contratistas con los que trabaja de forma regular.",
    },
  },
});
