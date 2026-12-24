import { type Requirement } from "../../requirement-contract";
import {
  CT_COMPLAINTS,
  DE_CHAPTER_7,
  DE_DISCRIMINATION,
  ME_4611,
  SEXUAL_ASSAULT_HOTLINE,
} from "./lesson-texts";
import { CONNECTICUT, DELAWARE, MAINE } from "./places";
import { CT_HARASSMENT_FAQ, CT_REGULATIONS, DE_711A, ME_807 } from "./texts";

const HOUR = 60;
/** The shortest six months in a calendar, so the day we show is never after the law's. */
const SIX_MONTHS_IN_DAYS = 181;
const YEAR_IN_DAYS = 365;

const connecticut = (article: string) => ({ article, text: CT_HARASSMENT_FAQ.id });
const connecticutRules = (article: string) => ({ article, text: CT_REGULATIONS.id });
const delaware = (article: string) => ({ article, text: DE_711A.id });
const maine = (article: string) => ({ article, text: ME_807.id });

const WHO_IN_CONNECTICUT = connecticut("Who needs to receive this training?");
const CONNECTICUT_CONTENT = connecticutRules("46a-54-204(c)(1)");

export const usHarassmentConnecticutDelawareMaine: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [CONNECTICUT_CONTENT, delaware("(g)(3)(a) and (b)"), maine("3")],
      id: "what-it-is",
      words: {
        en: "What sexual harassment is, with examples, and that it’s against the law",
        es: "Qué es el acoso sexual, con ejemplos, y que es ilegal",
      },
    },
    {
      by: "lesson",
      from: [
        connecticut("Public Acts 19-16 and 19-93"),
        CONNECTICUT_CONTENT,
        delaware("(g)(3)(c)"),
        maine("3"),
      ],
      id: "laws",
      words: {
        en: "The laws, and what a victim can get",
        es: "Las leyes, y lo que puede obtener una víctima",
      },
    },
    {
      by: "lesson",
      for: { places: [DELAWARE, MAINE] },
      from: [delaware("(g)(3)(c) and (d)"), maine("3")],
      id: "where-to-complain",
      words: {
        en: "How to complain in the company and to the state, and how to reach the state",
        es: "Cómo denunciar en la empresa y ante el estado, y cómo comunicarse con el estado",
      },
    },
    {
      by: "lesson",
      for: { places: [DELAWARE, MAINE] },
      from: [delaware("(g)(3)(e)"), maine("3")],
      id: "retaliation",
      words: { en: "No punishing somebody who complains", es: "No castigar a quien denuncia" },
    },
    {
      by: "lesson",
      for: { people: { at: "company", min: 50 }, places: [CONNECTICUT], roles: ["manager"] },
      from: [CONNECTICUT_CONTENT],
      id: "prevention",
      words: {
        en: "How to prevent it, and what can happen to whoever does it, in court too",
        es: "Cómo prevenirlo, y lo que le puede pasar a quien lo hace, también ante la justicia",
      },
    },
    {
      by: "lesson",
      for: { places: [DELAWARE, MAINE], roles: ["manager"] },
      from: [delaware("(g)(4)"), maine("3")],
      id: "managers",
      words: {
        en: "What managers must do to prevent it and to act right away",
        es: "Lo que debe hacer quien supervisa para prevenirlo y actuar de inmediato",
      },
    },
    {
      by: "company",
      for: { places: [CONNECTICUT] },
      from: [connecticut("What constitutes an “interactive” training?")],
      id: "answer-questions",
      todo: { en: "Answer people’s questions", es: "Responder las preguntas de la gente" },
      words: {
        en: "In Connecticut, a way to ask questions and get an answer within a reasonable time",
        es: "En Connecticut, una forma de hacer preguntas y recibir respuesta en un tiempo razonable",
      },
    },
    {
      by: "company",
      for: { places: [DELAWARE] },
      from: [delaware("(f)(3)")],
      id: "delaware-sheet",
      todo: {
        en: "Hand out Delaware’s information sheet",
        es: "Entregar la hoja informativa de Delaware",
      },
      words: {
        en: "In Delaware, the state’s information sheet for each person on the first day",
        es: "En Delaware, la hoja informativa del estado para cada persona el primer día",
      },
    },
    {
      by: "company",
      everyMonths: 12,
      for: { places: [MAINE] },
      from: [maine("1, 2 and 4")],
      id: "maine-notice",
      todo: {
        en: "Hang Maine’s poster and give the notice",
        es: "Colgar el cartel de Maine y dar el aviso",
      },
      words: {
        en: "In Maine, a poster, a written notice to each person every year, and a training made with the state’s checklist",
        es: "En Maine, un cartel, un aviso escrito a cada persona cada año, y una capacitación hecha con la lista del estado",
      },
    },
  ],
  basis: "law",
  check: [],
  id: "us-harassment-connecticut-delaware-maine",
  languages: ["es"],
  lessons: [
    {
      covers: ["what-it-is"],
      title: { en: "What harassment is, and what it isn’t", es: "Qué es acoso y qué no lo es" },
    },
    {
      covers: ["laws", "retaliation"],
      title: { en: "The law is on your side", es: "La ley está de tu lado" },
    },
    { covers: ["prevention"], title: { en: "Stopping it early", es: "Frenarlo a tiempo" } },
    {
      covers: ["where-to-complain", "answer-questions"],
      from: [
        { article: "300 days", text: CT_COMPLAINTS.id },
        { article: "302-761-8200", text: DE_DISCRIMINATION.id },
        { article: "300 days", text: DE_CHAPTER_7.id },
        { article: "300 days, under oath", text: ME_4611.id },
        { article: "800-656-4673", text: SEXUAL_ASSAULT_HOTLINE.id },
      ],
      title: { en: "Where to go for help", es: "Dónde pedir ayuda" },
    },
    { covers: ["managers"], title: { en: "If you lead people", es: "Si tienes gente a cargo" } },
  ],
  name: {
    en: "Sexual harassment at work, Connecticut, Delaware and Maine",
    es: "Acoso sexual en el trabajo, Connecticut, Delaware y Maine",
  },
  needs: [
    {
      id: "policy",
      words: { en: "Your policy on sexual harassment", es: "Tu política sobre acoso sexual" },
    },
    { id: "reportingChannel", words: { en: "How people complain", es: "Cómo se denuncia" } },
    {
      id: "questionsContact",
      words: {
        en: "Who answers questions about the training",
        es: "Quién responde las preguntas sobre la capacitación",
      },
    },
    { id: "workplaces", words: { en: "Where your people work", es: "Dónde trabaja tu gente" } },
  ],
  notice: [],
  offeredIn: [],
  online: {
    from: [
      connecticut("Does the training have to be live?"),
      connecticut("What constitutes an “interactive” training?"),
      delaware("(g)(1)"),
    ],
    words: {
      en: "Yes. Connecticut and Delaware want people to take part, and Connecticut wants their questions answered.",
      es: "Sí. Connecticut y Delaware piden que la gente participe, y Connecticut pide que se respondan sus preguntas.",
    },
  },
  places: [CONNECTICUT, DELAWARE, MAINE],
  proof: {
    keep: [{ after: "training", for: { places: [MAINE] }, from: [maine("4")], years: 3 }],
    shows: [{ fields: ["personName"], for: { places: [MAINE] }, from: [maine("4")] }],
    words: {
      en: "Maine asks for a record of the training and of who took it, for at least 3 years. Connecticut suggests keeping what was taught, who taught it, who took it and when, for at least a year.",
      es: "Maine pide un registro de la capacitación y de quién participó, por al menos 3 años. Connecticut sugiere guardar lo que se enseñó, quién enseñó, quién participó y cuándo, por al menos un año.",
    },
  },
  subject: "harassment",
  texts: [
    CT_HARASSMENT_FAQ,
    CT_REGULATIONS,
    DE_711A,
    ME_807,
    CT_COMPLAINTS,
    DE_DISCRIMINATION,
    DE_CHAPTER_7,
    ME_4611,
    SEXUAL_ASSAULT_HOTLINE,
  ],
  time: {
    minimum: [{ for: { places: [CONNECTICUT] }, from: [WHO_IN_CONNECTICUT], minutes: 2 * HOUR }],
    words: {
      en: "2 hours in Connecticut. Delaware and Maine set no hours.",
      es: "2 horas en Connecticut. Delaware y Maine no definen horas.",
    },
  },
  when: {
    again: [
      {
        for: { places: [CONNECTICUT] },
        from: [connecticut("How often do employers need to provide supplemental training?")],
        months: 120,
      },
      { for: { places: [DELAWARE] }, from: [delaware("(g)(2) and (g)(4)(a)")], months: 24 },
    ],
    first: [
      {
        countedFrom: "firstDay",
        days: SIX_MONTHS_IN_DAYS,
        for: { places: [CONNECTICUT] },
        from: [WHO_IN_CONNECTICUT],
      },
      {
        countedFrom: "newRole",
        days: YEAR_IN_DAYS,
        for: { places: [DELAWARE], roles: ["manager"] },
        from: [delaware("(g)(4)(a)")],
      },
      {
        countedFrom: "firstDay",
        days: YEAR_IN_DAYS,
        for: { places: [DELAWARE, MAINE] },
        from: [delaware("(g)(2)(a)"), maine("3")],
      },
    ],
    onChange: [],
    words: {
      en: "In Connecticut, in the first 6 months, and more training at least every 10 years. In Delaware, in the first year and then every 2 years. In Maine, once, in the first year.",
      es: "En Connecticut, en los primeros 6 meses, y más capacitación al menos cada 10 años. En Delaware, en el primer año y luego cada 2 años. En Maine, una vez, en el primer año.",
    },
  },
  who: {
    conditions: [
      { people: { at: "company", min: 3 }, places: [CONNECTICUT] },
      { places: [CONNECTICUT], roles: ["manager"] },
      { people: { at: "region", min: 50 }, places: [DELAWARE] },
      { people: { at: "workplace", min: 15 }, places: [MAINE] },
    ],
    from: [WHO_IN_CONNECTICUT, delaware("(g) and (g)(6)"), maine("3")],
    people: {
      en: "Every employee, with an extra part for managers",
      es: "Todo el personal, con una parte extra para quien supervisa",
    },
    words: {
      en: "In Connecticut, everybody from 3 employees, and only the managers in smaller companies. In Delaware, companies with 50 or more people in the state, except for whoever has been there under 6 months. In Maine, new hires in a workplace of 15 or more.",
      es: "En Connecticut, todos a partir de 3 personas empleadas, y solo quien supervisa en empresas más pequeñas. En Delaware, empresas con 50 personas o más en el estado, salvo quien lleva menos de 6 meses. En Maine, quien entra a un lugar de trabajo de 15 personas o más.",
    },
  },
};
