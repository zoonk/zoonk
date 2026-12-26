import { type Requirement } from "../../requirement-contract";
import { harassmentGroups } from "./harassment-connecticut-delaware-maine-groups";
import { COMPLAINTS_POLICY, HOW_TO_COMPLAIN, WHERE_THEY_WORK } from "./harassment-needs";
import {
  CT_COMPLAINTS,
  DE_CHAPTER_7,
  DE_DISCRIMINATION,
  ME_4611,
  SEXUAL_ASSAULT_HOTLINE,
} from "./lesson-texts";
import { CONNECTICUT, DELAWARE, MAINE } from "./places";
import { CT_HARASSMENT_FAQ, CT_REGULATIONS, DE_711A, ME_807 } from "./texts/east";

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
      from: [CONNECTICUT_CONTENT, delaware("(g)(3)(a) and (b)"), maine("(3)")],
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
        maine("(3)"),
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
      from: [delaware("(g)(3)(c) and (d)"), maine("(3)")],
      id: "where-to-complain",
      words: {
        en: "How to complain in the company and to the state, and how to reach the state",
        es: "Cómo denunciar en la empresa y ante el estado, y cómo comunicarse con el estado",
      },
    },
    {
      by: "lesson",
      for: { places: [DELAWARE, MAINE] },
      from: [delaware("(g)(3)(e)"), maine("(3)")],
      id: "retaliation",
      words: { en: "No punishing somebody who complains", es: "No castigar a quien denuncia" },
    },
    {
      by: "lesson",
      for: { groups: ["managers"], places: [CONNECTICUT] },
      from: [CONNECTICUT_CONTENT, connecticutRules("46a-54-204(b)")],
      id: "prevention",
      when: { en: "From 50 people", es: "Desde 50 personas" },
      words: {
        en: "How to prevent it, and what can happen to whoever does it, in court too",
        es: "Cómo prevenirlo, y lo que le puede pasar a quien lo hace, también ante la justicia",
      },
    },
    {
      by: "lesson",
      for: { groups: ["managers"], places: [DELAWARE, MAINE] },
      from: [delaware("(g)(4)"), maine("(3)")],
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
  asksMore: { kind: "notRead" },
  basis: "law",
  before: [{ kind: "notRead" }],
  check: [],
  cost: [{ kind: "notRead" }],
  groups: harassmentGroups,
  id: "us-harassment-connecticut-delaware-maine",
  inPlace: [
    {
      name: {
        en: "Sexual harassment at work, Connecticut",
        es: "Acoso sexual en el trabajo, Connecticut",
      },
      place: CONNECTICUT,
      who: {
        en: "Everybody from 3 employees, and only the managers in smaller companies.",
        es: "Todos a partir de 3 personas empleadas, y solo quien supervisa en empresas más pequeñas.",
      },
    },
    {
      name: {
        en: "Sexual harassment at work, Delaware",
        es: "Acoso sexual en el trabajo, Delaware",
      },
      place: DELAWARE,
      who: {
        en: "Companies with 50 or more people in the state.",
        es: "Empresas con 50 personas o más en el estado.",
      },
    },
    {
      name: { en: "Sexual harassment at work, Maine", es: "Acoso sexual en el trabajo, Maine" },
      place: MAINE,
      who: {
        en: "New hires in a workplace of 15 or more.",
        es: "Quien entra a un lugar de trabajo de 15 personas o más.",
      },
    },
  ],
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
    COMPLAINTS_POLICY,
    HOW_TO_COMPLAIN,
    {
      id: "questionsContact",
      words: {
        en: "Who answers questions about the training",
        es: "Quién responde las preguntas sobre la capacitación",
      },
    },
    WHERE_THEY_WORK,
  ],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [
        connecticut("Does the training have to be live?"),
        connecticut("What constitutes an “interactive” training?"),
        delaware("(g)(1)"),
      ],
      kind: "says",
      words: {
        en: "Yes. Connecticut and Delaware want people to take part, and Connecticut wants their questions answered.",
        es: "Sí. Connecticut y Delaware piden que la gente participe, y Connecticut pide que se respondan sus preguntas.",
      },
    },
  ],
  places: [CONNECTICUT, DELAWARE, MAINE],
  proof: {
    keepFor: [
      { after: "training", for: { places: [MAINE] }, from: [maine("(4)")], kind: "says", years: 3 },
      { kind: "notRead" },
    ],
    keeps: [
      {
        fields: ["personName"],
        for: { places: [MAINE] },
        from: [maine("(4)")],
        kind: "says",
        words: {
          en: "Maine asks for a record of the training and of who took it. Connecticut suggests keeping what was taught, who taught it, who took it and when, for at least a year.",
          es: "Maine pide un registro de la capacitación y de quién participó. Connecticut sugiere guardar lo que se enseñó, quién enseñó, quién participó y cuándo, por al menos un año.",
        },
      },
      { kind: "notRead" },
    ],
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
  who: {
    from: [WHO_IN_CONNECTICUT, delaware("(g) and (g)(6)"), maine("(3)")],
    leavesOut: [
      {
        from: [{ article: "(g) and (g)(6)", text: DE_711A.id }],
        words: {
          en: "In Delaware, contractors, applicants and whoever has been there under 6 months",
          es: "En Delaware, contratistas, postulantes y quien lleva menos de 6 meses",
        },
      },
    ],
    line: [
      {
        for: { places: [CONNECTICUT] },
        words: {
          en: "From 3 people. In smaller companies, only whoever leads people",
          es: "Desde 3 personas. En empresas más pequeñas, solo quien dirige a otros",
        },
      },
      {
        for: { places: [DELAWARE] },
        words: { en: "From 50 people in the state", es: "Desde 50 personas en el estado" },
      },
      {
        words: {
          en: "From 15 people in one workplace",
          es: "Desde 15 personas en un lugar de trabajo",
        },
      },
    ],
    words: {
      en: "In Connecticut, everybody from 3 employees, and only the managers in smaller companies. In Delaware, companies with 50 or more people in the state. In Maine, new hires in a workplace of 15 or more.",
      es: "En Connecticut, todos a partir de 3 personas empleadas, y solo quien supervisa en empresas más pequeñas. En Delaware, empresas con 50 personas o más en el estado. En Maine, quien entra a un lugar de trabajo de 15 personas o más.",
    },
  },
};
