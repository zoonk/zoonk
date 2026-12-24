import { type InPersonRequirement } from "../../requirement-contract";
import { OSHA_TRUCKS } from "./texts";

const source = (article: string) => ({ article, text: OSHA_TRUCKS.id });

const TEACHER = {
  en: "Somebody with the knowledge, training and experience to teach drivers and judge them",
  es: "Alguien con el conocimiento, la formación y la experiencia para enseñar a operadores y evaluarlos",
};

export const usForklifts: InPersonRequirement = {
  asks: [
    {
      by: "person",
      from: [source("(l)(3)(i)")],
      id: "truck",
      who: TEACHER,
      words: {
        en: "The truck: its controls, how it turns, what it can carry and what tips it over",
        es: "El montacargas: sus controles, cómo gira, cuánto carga y qué lo vuelca",
      },
    },
    {
      by: "person",
      from: [source("(l)(3)(ii)")],
      id: "workplace",
      who: TEACHER,
      words: {
        en: "Your workplace: floors, ramps, narrow aisles, loads and people walking",
        es: "Su lugar de trabajo: pisos, rampas, pasillos angostos, cargas y peatones",
      },
    },
    {
      by: "person",
      from: [source("(l)(2)(ii)")],
      id: "practice",
      who: TEACHER,
      words: {
        en: "Practice on the truck, and a look at how the person drives at work",
        es: "Práctica en el montacargas, y una evaluación de cómo lo maneja en el trabajo",
      },
    },
    {
      by: "company",
      from: [source("(l)(6)")],
      id: "certification",
      keptAs: "record",
      todo: { en: "Keep a record of each driver", es: "Guardar un registro de cada conductor" },
      words: {
        en: "A written record that each driver was trained and evaluated",
        es: "Una constancia escrita de que cada operador recibió la capacitación y la evaluación",
      },
    },
  ],
  basis: "law",
  check: [],
  id: "us-forklifts",
  languages: ["es"],
  name: { en: "Forklifts", es: "Montacargas" },
  needs: [],
  notice: [],
  offeredIn: [],
  online: {
    from: [source("(l)(2)(ii)")],
    words: {
      en: "Only the theory. The practice and the evaluation happen on the truck, at work.",
      es: "Solo la teoría. La práctica y la evaluación se hacen en el montacargas, en el trabajo.",
    },
  },
  places: [{ country: "US" }],
  proof: {
    keep: [],
    shows: [{ fields: ["date", "instructors", "personName"], from: [source("(l)(6)")] }],
    words: {
      en: "The driver’s name, the day of the training, the day of the evaluation and who did each. The rule doesn’t say for how long.",
      es: "El nombre del operador, el día de la capacitación, el día de la evaluación y quién hizo cada una. La norma no dice por cuánto tiempo.",
    },
  },
  subject: "forklifts",
  texts: [OSHA_TRUCKS],
  time: { minimum: [], words: { en: "The rule sets no hours.", es: "La norma no fija horas." } },
  when: {
    again: [{ from: [source("(l)(4)(iii)")], months: 36 }],
    first: [{ countedFrom: "newRole", days: 0, from: [source("(l)(1)(ii)")] }],
    onChange: [
      {
        from: [source("(l)(4)(ii)(A) to (C)")],
        words: {
          en: "When somebody drives unsafely, or has an accident or a near miss",
          es: "Cuando alguien maneja de forma insegura, o tiene un accidente o casi lo tiene",
        },
      },
      {
        from: [source("(l)(4)(ii)(D) and (E)")],
        words: {
          en: "When the truck or the workplace changes",
          es: "Cuando cambia el montacargas o el lugar de trabajo",
        },
      },
    ],
    words: {
      en: "Before driving one, and an evaluation at least every 3 years.",
      es: "Antes de manejar uno, y una evaluación al menos cada 3 años.",
    },
  },
  who: {
    conditions: [{ roles: ["forkliftDriver"], work: ["forklifts"] }],
    from: [source("(a)(1) and (l)(1)")],
    people: { en: "Whoever drives one", es: "Quien maneja uno" },
    words: {
      en: "Every company where somebody drives a forklift or another powered truck that moves goods. States with their own safety program can ask for more.",
      es: "Toda empresa donde alguien maneja un montacargas u otro vehículo con motor que mueve mercancía. Los estados con su propio programa de seguridad pueden pedir más.",
    },
  },
};
