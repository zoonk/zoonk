import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ } from "../unsaid";
import { MASSACHUSETTS, NEW_YORK, NEW_YORK_CITY, WASHINGTON_DC } from "./places";
import { DC_FOOD, MA_CHOKING, MA_FOOD } from "./texts/east";
import { NYC_FOOD } from "./texts/new-york";

export const usFoodManagers: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      for: { places: [NEW_YORK] },
      from: [{ article: "81.15(a)", text: NYC_FOOD.id }],
      id: "course",
      words: {
        en: "A food protection course the city gives or approves, before its exam",
        es: "Un curso de protección de alimentos que la ciudad da o aprueba, antes de su examen",
      },
    },
    {
      by: "person",
      from: [
        { article: "590.002", text: MA_FOOD.id },
        { article: "81.15(a)", text: NYC_FOOD.id },
        { article: "Certified food protection manager", text: DC_FOOD.id },
      ],
      id: "exam",
      who: {
        en: "The health department itself, or a certifier it accepts",
        es: "El propio departamento de salud, o una entidad que este acepta",
      },
      words: {
        en: "An exam on food safety the health department accepts",
        es: "Un examen sobre seguridad de los alimentos que acepta el departamento de salud",
      },
    },
    {
      by: "person",
      for: { places: [MASSACHUSETTS] },
      from: [{ article: "590.011(C)(3)(a)", text: MA_FOOD.id }],
      id: "allergies",
      who: { en: "A program the state recognizes", es: "Un programa que el estado reconoce" },
      words: {
        en: "A certificate on food allergies",
        es: "Un certificado sobre alergias alimentarias",
      },
    },
    {
      by: "person",
      for: { groups: ["staff"] },
      from: [{ article: "590.011(C)(3)(b)", text: MA_FOOD.id }],
      id: "allergies-for-all",
      who: { en: "The manager with the certificate", es: "El gerente con el certificado" },
      words: {
        en: "Food allergies, by each person’s job",
        es: "Alergias alimentarias, según el puesto de cada persona",
      },
    },
    {
      by: "person",
      for: { places: [MASSACHUSETTS] },
      from: [
        { article: "590.011(A)", text: MA_FOOD.id },
        { article: "605.004", text: MA_CHOKING.id },
      ],
      id: "choking",
      who: {
        en: "A trainer in a method the state approved",
        es: "Alguien que enseña un método aprobado por el estado",
      },
      words: {
        en: "In restaurants with 25 seats or more, somebody there while food is served who can help a person who’s choking",
        es: "En restaurantes con 25 asientos o más, alguien presente mientras se sirve comida que sepa ayudar a quien se atraganta",
      },
    },
    {
      by: "company",
      for: { places: [MASSACHUSETTS] },
      from: [
        { article: "605.004", text: MA_CHOKING.id },
        { article: "590.011(A)", text: MA_FOOD.id },
      ],
      id: "choking-list",
      todo: {
        en: "With 25 seats or more, list who can help somebody choking",
        es: "Con 25 asientos o más, tener la lista de quién sabe ayudar a quien se atraganta",
      },
      words: {
        en: "With 25 seats or more, a list of who was trained in it, and insurance that covers them",
        es: "Con 25 asientos o más, una lista de quién tomó esa capacitación, y un seguro que cubra a esas personas",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      again: [NOT_READ],
      first: [
        {
          countedFrom: "newRole",
          for: { places: [NEW_YORK] },
          from: [{ article: "81.15(a)", text: NYC_FOOD.id }],
          kind: "says",
          limits: [{ days: 0 }],
        },
        NOT_READ,
      ],
      from: [
        { article: "590.002", text: MA_FOOD.id },
        { article: "81.15(a)", text: NYC_FOOD.id },
        { article: "Certified food protection manager", text: DC_FOOD.id },
      ],
      holds: [
        {
          for: { places: [MASSACHUSETTS] },
          from: [{ article: "590.011(C)(3)(a)", text: MA_FOOD.id }],
          kind: "says",
          months: 60,
          words: { en: "The one on allergies.", es: "El de alergias." },
        },
        NOT_READ,
      ],
      id: "in-charge",
      lasts: [NOT_READ],
      starts: [NOT_READ],
      who: { en: "Whoever is in charge", es: "Quien está a cargo" },
    },
    {
      again: [NOT_READ],
      first: [NOT_READ],
      from: [{ article: "590.011(C)(3)(b)", text: MA_FOOD.id }],
      holds: [NOT_READ],
      id: "staff",
      lasts: [NOT_READ],
      places: [MASSACHUSETTS],
      starts: [NOT_READ],
      who: {
        en: "Everybody who works with food in Massachusetts",
        es: "Toda persona que trabaja con comida en Massachusetts",
      },
    },
  ],
  id: "us-food-managers",
  inPlace: [
    {
      name: { en: "Food safety, Massachusetts", es: "Seguridad de los alimentos, Massachusetts" },
      place: MASSACHUSETTS,
      who: {
        en: "Places that make or serve food. One manager or supervisor, 18 or older, takes it.",
        es: "Lugares que preparan o sirven comida. La toma quien dirige o supervisa el lugar, de 18 años o más.",
      },
    },
    {
      name: {
        en: "Food safety, New York City",
        es: "Seguridad de los alimentos, ciudad de Nueva York",
      },
      place: NEW_YORK,
      who: {
        en: "Places in New York City that make or serve food. Whoever took it is there all the hours you’re open.",
        es: "Lugares de la ciudad de Nueva York que preparan o sirven comida. Quien la tomó está todas las horas en que abres.",
      },
    },
    {
      name: {
        en: "Food safety, Washington, D.C.",
        es: "Seguridad de los alimentos, Washington, D. C.",
      },
      place: WASHINGTON_DC,
      who: {
        en: "Places that make or serve food. Whoever took it is there all the hours you’re open.",
        es: "Lugares que preparan o sirven comida. Quien la tomó está todas las horas en que abres.",
      },
    },
  ],
  languages: ["es"],
  name: {
    en: "Food safety: Massachusetts, New York City and Washington, D.C.",
    es: "Seguridad de los alimentos: Massachusetts, ciudad de Nueva York y Washington, D. C.",
  },
  online: [NOT_READ],
  places: [MASSACHUSETTS, NEW_YORK_CITY, WASHINGTON_DC],
  proof: {
    keepFor: [NOT_READ],
    keeps: [
      {
        fields: [],
        for: { places: [MASSACHUSETTS] },
        from: [{ article: "590.002, the certificate", text: MA_FOOD.id }],
        kind: "says",
        words: {
          en: "That person’s certificate, on the wall beside your food permit.",
          es: "El certificado de esa persona, en la pared junto a tu permiso de alimentos.",
        },
      },
      {
        fields: [],
        for: { places: [NEW_YORK] },
        from: [{ article: "81.15(b)", text: NYC_FOOD.id }],
        kind: "says",
        words: {
          en: "That person’s certificate, where an inspector can always see it.",
          es: "El certificado de esa persona, donde un inspector siempre pueda verlo.",
        },
      },
      NOT_READ,
    ],
  },
  subject: "food",
  texts: [MA_FOOD, MA_CHOKING, NYC_FOOD, DC_FOOD],
  who: {
    from: [
      { article: "590.002", text: MA_FOOD.id },
      { article: "81.15(a)", text: NYC_FOOD.id },
      { article: "81.15(a), all day", text: NYC_FOOD.id },
      { article: "Certified food protection manager", text: DC_FOOD.id },
    ],
    words: {
      en: "Places that make or serve food in Massachusetts, New York City and Washington, D.C. In New York City and Washington, D.C., that person is there all the hours you’re open. In Massachusetts it’s a manager or supervisor, 18 or older.",
      es: "Lugares que preparan o sirven comida en Massachusetts, la ciudad de Nueva York y Washington, D. C. En la ciudad de Nueva York y en Washington, D. C., esa persona está todas las horas en que abres. En Massachusetts es quien dirige o supervisa el lugar, de 18 años o más.",
    },
  },
  work: ["food"],
});
