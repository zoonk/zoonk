import { type LawGroup, type Requirement } from "../../requirement-contract";
import { COMPLAINTS_POLICY, HOW_TO_COMPLAIN, WHO_TO_TURN_TO } from "./harassment-needs";
import { IL_FILING, IL_HELPLINE, IL_OFFICES } from "./lesson-texts";
import { CHICAGO, ILLINOIS } from "./places";
import { CHICAGO_HARASSMENT, IL_HARASSMENT, IL_RESTAURANTS } from "./texts/west-and-midwest";

const HOUR = 60;

const state = (article: string) => ({ article, text: IL_HARASSMENT.id });
const restaurants = (article: string) => ({ article, text: IL_RESTAURANTS.id });
const city = (article: string) => ({ article, text: CHICAGO_HARASSMENT.id });

const inChicago = { schedules: ["chicago"] };
const IN_RESTAURANTS = { en: "In restaurants and bars", es: "En restaurantes y bares" };
const TRAINING = city("Training Requirements & Materials");

const shared = {
  again: [
    {
      for: inChicago,
      from: [city("Frequently Asked Questions, July 1 to June 30")],
      kind: "says",
      months: 12,
      windowOpens: "07-01",
    },
    { from: [state("Sexual Harassment Prevention Trainings")], kind: "says", months: 12 },
  ],
  first: [{ kind: "silent", read: [IL_HARASSMENT.id] }],
  from: [
    state("Sexual Harassment Prevention Requirements"),
    restaurants("Minimum Standards; Definitions"),
    city("Frequently Asked Questions"),
  ],
  holds: [{ kind: "notRead" }],
  lasts: [
    {
      for: { ...inChicago, groups: ["managers"] },
      from: [TRAINING],
      kind: "says",
      minutes: 3 * HOUR,
    },
    { for: inChicago, from: [TRAINING], kind: "says", minutes: 2 * HOUR },
    { kind: "silent", read: [IL_HARASSMENT.id] },
  ],
  starts: [{ kind: "notRead" }],
} satisfies Partial<LawGroup>;

export const usHarassmentIllinois: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [state("2-109(B)")],
      id: "what-it-is",
      words: { en: "What sexual harassment is", es: "Qué es el acoso sexual" },
    },
    {
      by: "lesson",
      from: [state("2-109(B)")],
      id: "examples",
      words: { en: "Examples of what isn’t allowed", es: "Ejemplos de lo que no está permitido" },
    },
    {
      by: "lesson",
      from: [state("2-109(B)")],
      id: "laws",
      words: {
        en: "The federal and state laws, and what a victim can get",
        es: "Las leyes federales y estatales, y lo que puede obtener una víctima",
      },
    },
    {
      by: "lesson",
      from: [state("2-109(B)")],
      id: "company-duties",
      words: {
        en: "What the company has to do: prevent it, look into it and fix it",
        es: "Lo que debe hacer la empresa: prevenirlo, investigarlo y corregirlo",
      },
    },
    {
      by: "lesson",
      for: inChicago,
      from: [TRAINING],
      id: "bystanders",
      minutes: HOUR,
      words: {
        en: "An hour on how to step in when it happens to somebody else",
        es: "Una hora sobre cómo intervenir cuando le pasa a otra persona",
      },
    },
    {
      by: "lesson",
      for: { ...inChicago, groups: ["managers"] },
      from: [TRAINING],
      id: "managers",
      minutes: HOUR,
      words: {
        en: "An hour more for whoever manages people",
        es: "Una hora más para quien tiene gente a cargo",
      },
    },
    {
      by: "lesson",
      from: [restaurants("2-110(C)")],
      id: "restaurants",
      when: IN_RESTAURANTS,
      words: {
        en: "What happens in restaurants and bars, and what a manager answers for",
        es: "Lo que pasa en restaurantes y bares, y de qué responde quien los administra",
      },
    },
    {
      by: "lesson",
      from: [
        { article: "877-236-7703", text: IL_HELPLINE.id },
        { article: "2 years", text: IL_FILING.id },
        { article: "312-814-6200", text: IL_OFFICES.id },
      ],
      id: "get-help",
      words: {
        en: "Where to get help, inside and outside",
        es: "Dónde pedir ayuda, dentro y fuera de la empresa",
      },
    },
    {
      by: "company",
      from: [state("Required Workplace Policies"), state("Required Workplace Postings")],
      id: "policy",
      todo: { en: "Hang the state’s posters", es: "Colgar los carteles del estado" },
      words: {
        en: "Your written policy, and the state’s posters where people see them",
        es: "Tu política por escrito, y los carteles del estado donde la gente los vea",
      },
    },
    {
      by: "company",
      from: [restaurants("2-110(B)")],
      id: "restaurant-policy",
      todo: {
        en: "Give new people the policy in two languages",
        es: "Dar la política en dos idiomas a quien entra",
      },
      when: IN_RESTAURANTS,
      words: {
        en: "In a restaurant or bar, the policy in English and Spanish, to each person in their first week",
        es: "En un restaurante o bar, la política en inglés y español, a cada persona en su primera semana",
      },
    },
    {
      by: "company",
      for: inChicago,
      from: [city("Links to templates: Policy & Notice Requirements")],
      id: "chicago-policy",
      todo: {
        en: "Give Chicago’s policy and hang its poster",
        es: "Dar la política de Chicago y colgar su cartel",
      },
      words: {
        en: "In Chicago, a policy with what the city asks for, in the person’s main language in their first week, and the city’s poster",
        es: "En Chicago, una política con lo que pide la ciudad, en el idioma principal de la persona en su primera semana, y el cartel de la ciudad",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "law",
  before: [{ kind: "notRead" }],
  check: [],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      ...shared,
      id: "everybody",
      isEveryone: true,
      who: { en: "Every employee, managers too", es: "Todo el personal, también quien supervisa" },
    },
    {
      ...shared,
      id: "managers",
      leads: true,
      who: { en: "Whoever leads people", es: "Quien tiene gente a cargo" },
    },
  ],
  id: "us-harassment-illinois",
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
      covers: ["restaurants"],
      title: { en: "Behind the bar and at the table", es: "Detrás de la barra y en la mesa" },
    },
    {
      covers: ["laws", "company-duties"],
      title: {
        en: "The law, and what your company owes you",
        es: "La ley, y lo que te debe tu empresa",
      },
    },
    {
      covers: ["get-help", "policy", "restaurant-policy", "chicago-policy"],
      title: { en: "Where to go for help", es: "Dónde pedir ayuda" },
    },
    { covers: ["bystanders"], title: { en: "When you see it happen", es: "Cuando ves que pasa" } },
    { covers: ["managers"], title: { en: "If you lead people", es: "Si tienes gente a cargo" } },
  ],
  name: { en: "Sexual harassment at work, Illinois", es: "Acoso sexual en el trabajo, Illinois" },
  needs: [
    COMPLAINTS_POLICY,
    HOW_TO_COMPLAIN,
    WHO_TO_TURN_TO,
    {
      id: "workplaces",
      words: {
        en: "Who works in Chicago, and who manages them",
        es: "Quién trabaja en Chicago, y quién supervisa a esas personas",
      },
    },
  ],
  notice: [],
  offeredIn: [{ from: [restaurants("2-110(C)")], languages: ["en", "es"], when: IN_RESTAURANTS }],
  online: [
    {
      from: [state("Option 2: Create your own training")],
      kind: "says",
      words: {
        en: "Yes. The state lets you make your own as long as it covers its four points. We found no rule that asks for a classroom.",
        es: "Sí. El estado te deja hacer la tuya mientras cubra sus cuatro puntos. No encontramos una regla que pida un salón de clases.",
      },
    },
  ],
  places: [ILLINOIS],
  proof: {
    keepFor: [
      {
        after: "training",
        for: inChicago,
        from: [city("Frequently Asked Questions, training records")],
        kind: "says",
        years: 5,
      },
      { kind: "silent", read: [IL_HARASSMENT.id] },
    ],
    keeps: [
      {
        fields: [],
        from: [city("Frequently Asked Questions, training records")],
        kind: "says",
        words: {
          en: "Chicago asks you to keep training records. The state’s page doesn’t say: keep the date, what was taught and who took it.",
          es: "Chicago pide guardar los registros. La página del estado no lo dice: guarda la fecha, lo que se enseñó y quién participó.",
        },
      },
    ],
  },
  schedules: [
    {
      from: [city("Frequently Asked Questions")],
      id: "chicago",
      words: { en: "People work in Chicago", es: "Hay gente que trabaja en Chicago" },
    },
    {
      from: [state("Sexual Harassment Prevention Requirements")],
      id: "illinois",
      words: { en: "Nobody works in Chicago", es: "Nadie trabaja en Chicago" },
    },
  ],
  subject: "harassment",
  texts: [IL_HARASSMENT, IL_RESTAURANTS, CHICAGO_HARASSMENT, IL_HELPLINE, IL_FILING, IL_OFFICES],
  who: {
    cities: [
      {
        from: [city("Frequently Asked Questions")],
        name: {
          en: "Sexual harassment at work, Chicago",
          es: "Acoso sexual en el trabajo, Chicago",
        },
        place: CHICAGO,
        words: {
          en: "Whoever works there, and their managers anywhere",
          es: "Quien trabaja allí, y quienes los supervisan desde cualquier lugar",
        },
      },
    ],
    from: [
      state("Sexual Harassment Prevention Requirements"),
      restaurants("Minimum Standards; Definitions"),
      city("Frequently Asked Questions"),
    ],
    words: {
      en: "Employers in Illinois, short-term, part-time and interns included. Restaurants and bars have an extra part. Chicago’s hours are for whoever works there, even from home, and for their managers anywhere.",
      es: "Las empresas de Illinois, también para personal temporal, de medio tiempo y en prácticas. Los restaurantes y bares tienen una parte extra. Las horas de Chicago son para quien trabaja ahí, incluso desde casa, y para sus supervisores en cualquier lugar.",
    },
  },
};
