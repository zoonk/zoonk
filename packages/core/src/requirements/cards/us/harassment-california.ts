import { type LawGroup, type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { CALIFORNIA } from "./places";
import { CA_HARASSMENT, CA_HARASSMENT_ANSWERS } from "./texts/california-work";

const HOUR = 60;

const source = (article: string) => ({ article, text: CA_HARASSMENT.id });

const shared = {
  again: [{ from: [source("(a)(1)")], kind: "says", months: 24 }],
  first: [
    { countedFrom: "firstDay", from: [source("(a)(1)")], kind: "says", limits: [{ months: 6 }] },
  ],
  from: [source("(a)(1)")],
  holds: [{ kind: "silent", read: [CA_HARASSMENT.id] }],
  lasts: [{ from: [source("(a)(1)")], kind: "says", minutes: HOUR }],
  starts: [{ kind: "silent", read: [CA_HARASSMENT.id] }],
} satisfies Partial<LawGroup>;

export const usHarassmentCalifornia: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [source("(a)(1), what it covers")],
      id: "the-law",
      words: {
        en: "What sexual harassment is, how to stop it, and what somebody it happened to can do",
        es: "Qué es el acoso sexual, cómo frenarlo y qué puede hacer quien lo sufrió",
      },
    },
    {
      by: "lesson",
      from: [source("(a)(3)")],
      id: "identity",
      words: {
        en: "Harassment over gender identity, how somebody shows it, or who they love, with examples",
        es: "Acoso por la identidad de género, cómo la expresa alguien o a quién ama, con ejemplos",
      },
    },
    {
      by: "lesson",
      from: [source("(a)(2)")],
      id: "abuse",
      words: {
        en: "Abuse at work that isn’t about sex, such as insults, threats or ruining somebody’s work",
        es: "Maltrato en el trabajo que no es sexual, como insultos, amenazas o arruinar el trabajo de alguien",
      },
    },
    {
      by: "lesson",
      for: { groups: ["managers"] },
      from: [source("(a)(1), what it covers")],
      id: "managers",
      words: {
        en: "Examples of how whoever leads people prevents harassment and retaliation",
        es: "Ejemplos de cómo quien supervisa evita el acoso y las represalias",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "silent", read: [CA_HARASSMENT.id] }],
  cost: [
    {
      from: [source("(d)")],
      kind: "says",
      words: {
        en: "The state can get an order that makes the company do it.",
        es: "El estado puede pedir una orden que obligue a la empresa a hacerlo.",
      },
    },
  ],
  groups: [
    {
      ...shared,
      id: "everybody",
      isEveryone: true,
      who: {
        en: "Everybody you employ in California",
        es: "Toda persona que empleas en California",
      },
    },
    {
      ...shared,
      first: [
        { countedFrom: "newRole", from: [source("(a)(1)")], kind: "says", limits: [{ months: 6 }] },
      ],
      id: "managers",
      lasts: [{ from: [source("(a)(1)")], kind: "says", minutes: 2 * HOUR }],
      leads: true,
      who: { en: "Whoever leads people", es: "Quien tiene gente a cargo" },
    },
    {
      ...shared,
      first: [
        {
          countedFrom: "firstDay",
          from: [source("(f)")],
          kind: "says",
          limits: [{ days: 30 }, { hoursWorked: 100 }],
          words: {
            en: "Whoever comes from a staffing agency takes it there, not with you.",
            es: "Quien viene de una agencia de empleo la toma allí, no contigo.",
          },
        },
      ],
      from: [source("(f)")],
      id: "short-jobs",
      who: {
        en: "Whoever is hired for less than 6 months",
        es: "Quien entra por menos de 6 meses",
      },
    },
  ],
  id: "us-harassment-california",
  languages: ["es"],
  name: { en: "Harassment at work, California", es: "Acoso en el trabajo, California" },
  online: [
    {
      from: [source("(a)(1), who teaches"), source("(i)"), source("(k)")],
      kind: "says",
      words: {
        en: "Yes, when it asks questions along the way and comes from somebody who knows how to prevent harassment, discrimination and retaliation. The state has free courses of its own, in English, Spanish and other languages.",
        es: "Sí, si hace preguntas en el camino y la da alguien que sabe cómo prevenir el acoso, la discriminación y las represalias. El estado tiene cursos gratuitos, en español, inglés y otros idiomas.",
      },
    },
  ],
  places: [CALIFORNIA],
  proof: {
    keepFor: [
      {
        after: "training",
        from: [
          { article: "How long should employers keep a record?", text: CA_HARASSMENT_ANSWERS.id },
        ],
        kind: "says",
        years: 2,
      },
    ],
    keeps: [
      {
        fields: ["personName", "date", "content", "courseMaterial", "instructors"],
        from: [
          { article: "How long should employers keep a record?", text: CA_HARASSMENT_ANSWERS.id },
        ],
        kind: "says",
        words: {
          en: "Who took it, when, what kind of training it was, a copy of everything used to teach it, and who gave it. The sign-in sheet and the certificates too, if there were any.",
          es: "Quién la tomó, cuándo, qué tipo de capacitación fue, una copia de todo lo que se usó para darla y quién la dio. También la hoja de asistencia y los certificados, si los hubo.",
        },
      },
    ],
  },
  subject: "harassment",
  texts: [CA_HARASSMENT, CA_HARASSMENT_ANSWERS],
  who: {
    from: [
      source("(h)(1)"),
      source("(m)"),
      {
        article: "independent contractors, volunteers, and unpaid interns",
        text: CA_HARASSMENT_ANSWERS.id,
      },
    ],
    line: [
      {
        words: {
          en: "From 5 people, contractors, volunteers and interns too",
          es: "Desde 5 personas, también contratistas, voluntarios y pasantes",
        },
      },
    ],
    words: {
      en: "Every company with 5 people or more. Contractors, volunteers and unpaid interns count, and don’t have to take it. Whoever took a valid one in the last 2 years only reads and signs for your policy in their first 6 months, and takes it again 2 years after that training.",
      es: "Toda empresa con 5 personas o más. Contratistas, voluntarios y practicantes sin sueldo cuentan, y no tienen que tomarla. Quien tomó una válida en los últimos 2 años solo lee tu política y firma que la recibió en sus primeros 6 meses, y la repite 2 años después de aquella capacitación.",
    },
  },
});
