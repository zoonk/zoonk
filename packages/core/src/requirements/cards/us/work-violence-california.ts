import { type Requirement } from "../../requirement-contract";
import { CA_VIOLENCE_DRAFTS, CA_VIOLENCE_GUIDE } from "./lesson-texts";
import { CALIFORNIA } from "./places";
import { CA_LABOR_6401_9 } from "./texts/california-work";

const law = (article: string) => ({ article, text: CA_LABOR_6401_9.id });

export const usWorkViolenceCalifornia: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [law("(e)(2)(A)")],
      id: "the-plan",
      words: {
        en: "Your company’s plan: what it says, how to get a free copy and how to help improve it",
        es: "El plan de tu empresa: qué dice, cómo obtener una copia gratis y cómo ayudar a mejorarlo",
      },
    },
    {
      by: "lesson",
      from: [law("(e)(2)(B)"), law("(a)(6)")],
      id: "what-counts",
      words: {
        en: "What counts as violence at work, threats too, and what the law asks",
        es: "Qué cuenta como violencia en el trabajo, también las amenazas, y qué pide la ley",
      },
    },
    {
      by: "lesson",
      from: [law("(e)(2)(C)")],
      id: "report",
      words: {
        en: "How to report it to the company or the police without being punished for it",
        es: "Cómo denunciarlo a la empresa o a la policía sin que te castiguen por eso",
      },
    },
    {
      by: "lesson",
      from: [law("(e)(2)(D)")],
      id: "your-job",
      words: {
        en: "The dangers of your own job, what the company did about them, how to get help and how to avoid being hurt",
        es: "Los peligros de tu propio trabajo, qué hizo la empresa, cómo pedir ayuda y cómo evitar que te lastimen",
      },
    },
    {
      by: "lesson",
      from: [law("(e)(2)(E)"), law("(f)(6)")],
      id: "log",
      words: {
        en: "The list of violent incidents, and how to get a copy of the records",
        es: "La lista de incidentes violentos, y cómo obtener una copia de los registros",
      },
    },
    {
      by: "person",
      from: [law("(e)(2)(F)")],
      id: "questions",
      who: {
        en: "Somebody who knows your company’s plan well",
        es: "Alguien que conozca bien el plan de tu empresa",
      },
      words: {
        en: "Questions and answers about the plan",
        es: "Preguntas y respuestas sobre el plan",
      },
    },
    {
      by: "company",
      everyMonths: 12,
      from: [law("(c)")],
      id: "written-plan",
      todo: { en: "Write a plan for each place", es: "Escribir un plan para cada lugar" },
      words: {
        en: "A written plan for each place and kind of work, made with your people and reviewed every year",
        es: "Un plan por escrito para cada lugar y tipo de trabajo, hecho con tu gente y revisado cada año",
      },
    },
    {
      by: "company",
      from: [law("(d)"), law("(f)")],
      id: "records",
      todo: { en: "Keep a list of every incident", es: "Llevar una lista de cada incidente" },
      words: {
        en: "A list of every violent incident, without names, and the investigations, kept for 5 years",
        es: "Una lista de cada incidente violento, sin nombres, y las investigaciones, guardadas 5 años",
      },
    },
  ],
  asksMore: { kind: "silent", read: [CA_LABOR_6401_9.id] },
  basis: "law",
  before: [
    {
      from: [law("(e)(1)"), law("(e)(2)(A)")],
      kind: "says",
      need: "emergencyPlan",
      words: {
        en: "Your plan against violence at work",
        es: "Tu plan contra la violencia en el trabajo",
      },
    },
  ],
  check: [],
  coming: [
    {
      from: [
        { article: "adoption by December 31, 2026", text: CA_VIOLENCE_GUIDE.id },
        { article: "drafts of 2026", text: CA_VIOLENCE_DRAFTS.id },
      ],
      words: {
        en: "California is writing a fuller rule on violence at work. It was due by December 31, 2026, and isn’t adopted yet, so there’s no day for when it starts.",
        es: "California prepara una norma más completa sobre la violencia en el trabajo. Debía aprobarse a más tardar el 31 de diciembre de 2026 y todavía no está aprobada, así que no hay fecha de inicio.",
      },
    },
  ],
  cost: [
    {
      from: [law("(g)")],
      kind: "says",
      words: {
        en: "California can fine the company.",
        es: "California puede multar a la empresa.",
      },
    },
  ],
  groups: [
    {
      again: [{ from: [law("(e)(2)")], kind: "says", months: 12 }],
      first: [
        {
          countedFrom: "firstDay",
          from: [law("(e)(2)")],
          kind: "says",
          limits: [],
          words: {
            en: "When the plan starts. The law sets no day for somebody new.",
            es: "Cuando empieza el plan. La ley no define un día para alguien nuevo.",
          },
        },
      ],
      from: [law("(b)")],
      holds: [{ kind: "silent", read: [CA_LABOR_6401_9.id] }],
      id: "everybody",
      isEveryone: true,
      lasts: [{ kind: "silent", read: [CA_LABOR_6401_9.id] }],
      starts: [
        {
          from: [law("(e)(3)")],
          kind: "says",
          words: { en: "A new danger is found", es: "Se descubre un peligro nuevo" },
        },
        {
          from: [law("(e)(3)")],
          kind: "says",
          words: { en: "The plan changes", es: "El plan cambia" },
        },
      ],
      who: { en: "Every employee", es: "Todo el personal" },
    },
  ],
  id: "us-work-violence-california",
  languages: ["es"],
  lessons: [
    {
      covers: ["what-counts"],
      picture: "speech bubble",
      title: { en: "A threat counts too", es: "Una amenaza también cuenta" },
    },
    {
      covers: ["your-job"],
      picture: "warning triangle",
      title: { en: "Where your job can go wrong", es: "Dónde puede haber peligro en tu trabajo" },
    },
    {
      covers: ["the-plan", "written-plan"],
      picture: "map",
      title: { en: "Your workplace’s plan", es: "El plan de tu lugar de trabajo" },
    },
    {
      covers: ["your-job"],
      picture: "open door",
      title: { en: "Getting out and getting help", es: "Salir y pedir ayuda" },
    },
    {
      covers: ["report", "log", "records"],
      from: [{ article: "15 calendar days", text: CA_VIOLENCE_GUIDE.id }],
      picture: "notepad",
      title: { en: "Say it, and it gets written down", es: "Dilo, y queda registrado" },
    },
  ],
  name: { en: "Violence at work, California", es: "Violencia en el trabajo, California" },
  needs: [
    {
      id: "emergencyPlan",
      mayStayOnPaper: [law("(c)(1)(B)")],
      template: { article: "Model written plan", text: CA_VIOLENCE_GUIDE.id },
      words: {
        en: "Your plan against violence at work",
        es: "Tu plan contra la violencia en el trabajo",
      },
    },
    {
      id: "risks",
      words: {
        en: "The dangers of each job, and what you did about them",
        es: "Los peligros de cada trabajo, y qué hiciste al respecto",
      },
    },
    { id: "reportingChannel", words: { en: "How people report it", es: "Cómo se denuncia" } },
    {
      id: "questionsContact",
      words: {
        en: "Who answers questions about the plan",
        es: "Quién responde las preguntas sobre el plan",
      },
    },
  ],
  notice: [],
  offeredIn: [{ from: [law("(e)(1)")], languages: ["personsOwn"] }],
  online: [
    {
      from: [law("(e)(2)(F)")],
      kind: "says",
      words: {
        en: "The lessons, yes. The law also wants time to ask questions to somebody who knows your plan.",
        es: "Las lecciones, sí. La ley también pide un momento para hacer preguntas a alguien que conozca tu plan.",
      },
    },
  ],
  places: [CALIFORNIA],
  proof: {
    keepFor: [{ after: "training", from: [law("(f)(2)")], kind: "says", years: 1 }],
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
        from: [law("(f)(2)")],
        kind: "says",
        words: {
          en: "The dates, what was taught, who taught it and why they can, and the name and job of each person.",
          es: "Las fechas, lo que se enseñó, quién enseñó y con qué preparación, y el nombre y puesto de cada persona.",
        },
      },
    ],
  },
  subject: "workViolence",
  texts: [CA_LABOR_6401_9, CA_VIOLENCE_GUIDE, CA_VIOLENCE_DRAFTS],
  who: {
    from: [law("(b)"), law("(b)(2)(E)")],
    leavesOut: [
      {
        from: [law("(b)(2)(A)")],
        words: {
          en: "Hospitals, care homes, home care, driving patients, drug treatment and care for people in jail, which have a rule of their own",
          es: "Hospitales, hogares de cuidado, cuidado a domicilio, traslado de pacientes, tratamiento de adicciones y atención a personas en la cárcel, que tienen su propia regla",
        },
      },
      {
        from: [law("(b)(2)(F)")],
        words: {
          en: "Places where fewer than 10 people work at the same time, the public can’t enter, and the state’s basic safety program is followed",
          es: "Lugares donde trabajan menos de 10 personas al mismo tiempo, no entra el público y se sigue el programa básico de seguridad del estado",
        },
      },
    ],
    line: [
      {
        words: {
          en: "Everybody, but for hospitals and some small places closed to the public",
          es: "Todos, menos los hospitales y algunos lugares pequeños cerrados al público",
        },
      },
    ],
    words: {
      en: "Almost every workplace in California, an ordinary clinic too. A place is out only when fewer than 10 people work there at the same time, the public can’t enter and you follow the state’s basic safety program. Out too is whoever works from a place they chose.",
      es: "Casi todos los lugares de trabajo de California, también una clínica común. Un lugar queda fuera solo cuando trabajan allí menos de 10 personas al mismo tiempo, no entra el público y sigues el programa básico de seguridad del estado. También queda fuera quien trabaja desde un lugar que eligió.",
    },
  },
};
