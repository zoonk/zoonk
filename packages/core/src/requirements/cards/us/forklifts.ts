import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { OSHA_TRUCKS } from "./texts/osha";

export const usForklifts: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [
        { article: "(l)(3)(i)", text: OSHA_TRUCKS.id },
        { article: "(l)(2)(iii)", text: OSHA_TRUCKS.id },
      ],
      id: "truck",
      who: {
        en: "Somebody with the knowledge, training and experience to teach drivers and judge them",
        es: "Alguien con el conocimiento, la formación y la experiencia para enseñar a operadores y evaluarlos",
      },
      words: {
        en: "The truck: its controls, how it turns, what it can carry and what tips it over",
        es: "El montacargas: sus controles, cómo gira, cuánto carga y qué lo vuelca",
      },
    },
    {
      by: "person",
      from: [{ article: "(l)(3)(ii)", text: OSHA_TRUCKS.id }],
      id: "workplace",
      who: {
        en: "Somebody with the knowledge, training and experience to teach drivers and judge them",
        es: "Alguien con el conocimiento, la formación y la experiencia para enseñar a operadores y evaluarlos",
      },
      words: {
        en: "Your workplace: floors, ramps, narrow aisles, loads and people walking",
        es: "Su lugar de trabajo: pisos, rampas, pasillos angostos, cargas y peatones",
      },
    },
    {
      by: "person",
      from: [{ article: "(l)(2)(ii)", text: OSHA_TRUCKS.id }],
      id: "practice",
      who: {
        en: "Somebody with the knowledge, training and experience to teach drivers and judge them",
        es: "Alguien con el conocimiento, la formación y la experiencia para enseñar a operadores y evaluarlos",
      },
      words: {
        en: "Practice on the truck, and a look at how the person drives at work",
        es: "Práctica en el montacargas, y una evaluación de cómo lo maneja en el trabajo",
      },
    },
    {
      by: "company",
      from: [{ article: "(l)(6)", text: OSHA_TRUCKS.id }],
      id: "certification",
      keptAs: "record",
      todo: { en: "Keep a record of each driver", es: "Guardar un registro de cada conductor" },
      words: {
        en: "A written record that each driver was trained and evaluated",
        es: "Una constancia escrita de que cada operador recibió la capacitación y la evaluación",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      again: [
        {
          from: [{ article: "(l)(4)(iii)", text: OSHA_TRUCKS.id }],
          kind: "says",
          months: 36,
          words: {
            en: "It’s a look at how they drive. They train again only when something below happens.",
            es: "Es una evaluación de cómo manejan. Se capacitan de nuevo solo si pasa algo de lo de abajo.",
          },
        },
      ],
      first: [
        {
          countedFrom: "newRole",
          from: [{ article: "(l)(1)(ii)", text: OSHA_TRUCKS.id }],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [{ article: "(l)(1)(i)", text: OSHA_TRUCKS.id }],
      holds: [NOT_READ],
      id: "drivers",
      lasts: [silent(OSHA_TRUCKS)],
      reaches: [{ does: ["forklifts"] }],
      starts: [
        {
          from: [{ article: "(l)(4)(ii)(A) to (C)", text: OSHA_TRUCKS.id }],
          kind: "says",
          words: {
            en: "Somebody drives unsafely, or has an accident or a near miss",
            es: "Alguien maneja sin cuidado, o tiene un accidente o casi lo tiene",
          },
        },
        {
          from: [{ article: "(l)(4)(ii)(D) and (E)", text: OSHA_TRUCKS.id }],
          kind: "says",
          words: {
            en: "They get another kind of truck, or a change at work affects how safe it is",
            es: "Le toca otro tipo de montacargas, o un cambio en el trabajo afecta la seguridad",
          },
        },
      ],
      who: { en: "Whoever drives one", es: "Quien maneja uno" },
    },
  ],
  id: "us-forklifts",
  languages: ["es"],
  name: { en: "Forklifts", es: "Montacargas" },
  online: [
    {
      from: [{ article: "(l)(2)(ii)", text: OSHA_TRUCKS.id }],
      kind: "says",
      words: {
        en: "Only the theory. The practice and the evaluation happen on the truck, at work.",
        es: "Solo la teoría. La práctica y la evaluación se hacen en el montacargas, en el trabajo.",
      },
    },
  ],
  places: [{ country: "US" }],
  proof: {
    keepFor: [silent(OSHA_TRUCKS)],
    keeps: [
      {
        fields: ["date", "instructors", "personName"],
        from: [{ article: "(l)(6)", text: OSHA_TRUCKS.id }],
        kind: "says",
        words: {
          en: "The driver’s name, the day of the training, the day of the evaluation and who did each.",
          es: "El nombre del operador, el día de la capacitación, el día de la evaluación y quién hizo cada una.",
        },
      },
    ],
  },
  subject: "forklifts",
  texts: [OSHA_TRUCKS],
  who: {
    from: [{ article: "(l)(1)(i)", text: OSHA_TRUCKS.id }],
    words: {
      en: "Every company where somebody drives a forklift or another powered truck that moves goods. States with their own safety program can ask for more.",
      es: "Toda empresa donde alguien maneja un montacargas u otro vehículo con motor que mueve mercancía. Los estados con su propio programa de seguridad pueden pedir más.",
    },
  },
});
