import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { CALIFORNIA, WASHINGTON_STATE } from "./places";
import { CA_HEAT_INDOORS, CA_HEAT_OUTDOORS } from "./texts/california-work";
import { WA_HEAT, WA_HEAT_SCOPE } from "./texts/washington";

const AGAIN: LawWithoutCourse["groups"][number]["again"] = [
  {
    for: { places: [WASHINGTON_STATE] },
    from: [{ article: "(1)", text: WA_HEAT.id }],
    kind: "says",
    months: 12,
  },
  silent(CA_HEAT_INDOORS, CA_HEAT_OUTDOORS),
];

export const usHeat: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [
        { article: "(h)(1)", text: CA_HEAT_INDOORS.id },
        { article: "(h)(1)", text: CA_HEAT_OUTDOORS.id },
        { article: "(2)", text: WA_HEAT.id },
      ],
      id: "everybody",
      words: {
        en: "Water, rest and shade, the signs of heat illness, and what to do when somebody has them",
        es: "Agua, descanso y sombra, las señales de un golpe de calor, y qué hacer cuando alguien las tiene",
      },
    },
    {
      by: "person",
      for: { places: [CALIFORNIA] },
      from: [
        { article: "(h)(1)(B)", text: CA_HEAT_INDOORS.id },
        { article: "(h)(1)(B)", text: CA_HEAT_OUTDOORS.id },
      ],
      id: "your-plan",
      who: { en: "Somebody who knows your plan", es: "Alguien que conoce tu plan" },
      words: {
        en: "Your own plan: where the water and the cool place are, and your people’s right to use them",
        es: "Tu propio plan: dónde están el agua y el lugar fresco, y el derecho de tu gente a usarlos",
      },
    },
    {
      by: "person",
      for: { places: [CALIFORNIA] },
      from: [
        { article: "(h)(1)(D)", text: CA_HEAT_INDOORS.id },
        { article: "(h)(1)(D)", text: CA_HEAT_OUTDOORS.id },
      ],
      id: "getting-used",
      who: { en: "Somebody who knows your plan", es: "Alguien que conoce tu plan" },
      words: {
        en: "How people get used to the heat little by little, the way your plan says",
        es: "Cómo la gente se acostumbra poco a poco al calor, como dice tu plan",
      },
    },
    {
      by: "person",
      for: { places: [CALIFORNIA] },
      from: [
        { article: "(h)(1)(G) to (I)", text: CA_HEAT_INDOORS.id },
        { article: "(h)(1)(G) to (I)", text: CA_HEAT_OUTDOORS.id },
      ],
      id: "emergency",
      who: { en: "Somebody who knows your plan", es: "Alguien que conoce tu plan" },
      words: {
        en: "Who calls for help, and how an ambulance finds you",
        es: "Quién pide ayuda, y cómo los encuentra una ambulancia",
      },
    },
    {
      by: "lesson",
      for: { groups: ["managers"] },
      from: [
        { article: "(h)(2)", text: CA_HEAT_INDOORS.id },
        { article: "(h)(2)", text: CA_HEAT_OUTDOORS.id },
        { article: "(3)", text: WA_HEAT.id },
      ],
      id: "managers",
      words: {
        en: "What whoever leads people does, before leading work in the heat",
        es: "Lo que hace quien supervisa, antes de supervisar trabajo con calor",
      },
    },
    {
      by: "company",
      for: { places: [CALIFORNIA] },
      from: [
        { article: "(i)", text: CA_HEAT_INDOORS.id },
        { article: "(i)", text: CA_HEAT_OUTDOORS.id },
      ],
      id: "plan",
      todo: {
        en: "Write your heat plan in both languages",
        es: "Escribir tu plan contra el calor en los dos idiomas",
      },
      words: {
        en: "A written plan against heat illness, in English and in the language most of your people understand, kept where they work",
        es: "Un plan por escrito contra el calor, en inglés y en el idioma que entiende la mayoría de tu gente, en el lugar de trabajo",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [
    {
      for: { places: [CALIFORNIA] },
      from: [
        { article: "(i)", text: CA_HEAT_INDOORS.id },
        { article: "(i)", text: CA_HEAT_OUTDOORS.id },
      ],
      kind: "says",
      words: {
        en: "Your written plan against heat illness",
        es: "Tu plan por escrito contra el calor",
      },
    },
    NOT_READ,
  ],
  cost: [NOT_READ],
  groups: [
    {
      again: AGAIN,
      first: [
        {
          countedFrom: "newRole",
          from: [
            { article: "(h)(1)", text: CA_HEAT_INDOORS.id },
            { article: "(h)(1)", text: CA_HEAT_OUTDOORS.id },
            { article: "(1)", text: WA_HEAT.id },
          ],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [
        { article: "(h)(1)", text: CA_HEAT_INDOORS.id },
        { article: "(h)(1)", text: CA_HEAT_OUTDOORS.id },
        { article: "(1)", text: WA_HEAT.id },
      ],
      holds: [NOT_READ],
      id: "exposed",
      lasts: [silent(CA_HEAT_INDOORS, CA_HEAT_OUTDOORS, WA_HEAT)],
      starts: [silent(CA_HEAT_INDOORS, CA_HEAT_OUTDOORS, WA_HEAT)],
      who: { en: "Whoever works in the heat", es: "Quien trabaja con calor" },
    },
    {
      again: AGAIN,
      first: [
        {
          countedFrom: "newRole",
          from: [
            { article: "(h)(2)", text: CA_HEAT_INDOORS.id },
            { article: "(h)(2)", text: CA_HEAT_OUTDOORS.id },
            { article: "(3)", text: WA_HEAT.id },
          ],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [
        { article: "(h)(2)", text: CA_HEAT_INDOORS.id },
        { article: "(h)(2)", text: CA_HEAT_OUTDOORS.id },
        { article: "(3)", text: WA_HEAT.id },
      ],
      holds: [NOT_READ],
      id: "managers",
      lasts: [silent(CA_HEAT_INDOORS, CA_HEAT_OUTDOORS, WA_HEAT)],
      leads: true,
      starts: [silent(CA_HEAT_INDOORS, CA_HEAT_OUTDOORS, WA_HEAT)],
      who: { en: "Whoever leads them", es: "Quien supervisa a esa gente" },
    },
  ],
  id: "us-heat",
  inPlace: [
    {
      name: { en: "Working in the heat, California", es: "Trabajar con calor, California" },
      place: CALIFORNIA,
      who: {
        en: "Companies whose people work in the heat, outdoors or indoors, such as a kitchen or a warehouse that gets to 82 °F.",
        es: "Empresas cuyo personal trabaja con calor, al aire libre o bajo techo, como una cocina o un almacén que llega a 82 °F.",
      },
    },
    {
      name: {
        en: "Working in the heat, Washington State",
        es: "Trabajar con calor, estado de Washington",
      },
      place: WASHINGTON_STATE,
      who: {
        en: "Companies whose people work outdoors in the heat.",
        es: "Empresas cuyo personal trabaja al aire libre con calor.",
      },
    },
  ],
  languages: ["es"],
  name: {
    en: "Working in the heat, California and Washington State",
    es: "Trabajar con calor, California y estado de Washington",
  },
  online: [silent(CA_HEAT_INDOORS, CA_HEAT_OUTDOORS, WA_HEAT)],
  places: [CALIFORNIA, WASHINGTON_STATE],
  proof: {
    keepFor: [silent(CA_HEAT_INDOORS, CA_HEAT_OUTDOORS, WA_HEAT)],
    keeps: [silent(CA_HEAT_INDOORS, CA_HEAT_OUTDOORS, WA_HEAT)],
  },
  subject: "heat",
  texts: [CA_HEAT_INDOORS, CA_HEAT_OUTDOORS, WA_HEAT, WA_HEAT_SCOPE],
  who: {
    from: [
      { article: "(a)(1)", text: CA_HEAT_INDOORS.id },
      { article: "(a)(1)(C)", text: CA_HEAT_INDOORS.id },
      { article: "(h)(1)", text: CA_HEAT_OUTDOORS.id },
      { article: "(1)", text: WA_HEAT.id },
      { article: "(1) and (3)", text: WA_HEAT_SCOPE.id },
    ],
    leavesOut: [
      {
        for: { places: [CALIFORNIA] },
        from: [{ article: "(a)(1)(C)", text: CA_HEAT_INDOORS.id }],
        words: {
          en: "In California, indoors, under 15 minutes an hour in the heat, while it stays below 95 °F",
          es: "En California, bajo techo, menos de 15 minutos por hora con calor, mientras no llegue a 95 °F",
        },
      },
      {
        for: { places: [WASHINGTON_STATE] },
        from: [{ article: "(1) and (3)", text: WA_HEAT_SCOPE.id }],
        words: {
          en: "In Washington State, up to 15 minutes an hour outdoors",
          es: "En el estado de Washington, hasta 15 minutos por hora al aire libre",
        },
      },
    ],
    words: {
      en: "Companies whose people work outdoors in the heat. In California also indoors, such as a kitchen or a warehouse that gets to 82 °F.",
      es: "Empresas cuyo personal trabaja al aire libre con calor. En California también bajo techo, como una cocina o un almacén que llega a 82 °F.",
    },
  },
  work: ["heat"],
});
