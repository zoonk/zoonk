import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { MASSACHUSETTS, NEW_YORK_CITY, WASHINGTON_DC } from "./places";
import { DC_FOOD, MA_FOOD } from "./texts/east";
import { NYC_FOOD } from "./texts/new-york";

const massachusetts = (article: string) => ({ article, text: MA_FOOD.id });
const city = (article: string) => ({ article, text: NYC_FOOD.id });
const capital = { article: "Certified food protection manager", text: DC_FOOD.id };
const inMassachusetts = { places: [MASSACHUSETTS] };

export const usFoodManagers: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [massachusetts("590.002"), city("81.15(a)"), capital],
      id: "exam",
      words: {
        en: "An exam on food safety that the place accepts, for whoever is in charge",
        es: "Un examen de seguridad alimentaria que el lugar acepta, para quien está a cargo",
      },
    },
    {
      by: "person",
      for: inMassachusetts,
      from: [massachusetts("590.011(C)")],
      id: "allergies",
      who: { en: "A program the state recognizes", es: "Un programa que el estado reconoce" },
      words: {
        en: "Food allergies: a certificate for that person, and training for everybody by their job",
        es: "Alergias alimentarias: un certificado para esa persona, y capacitación para todos según su puesto",
      },
    },
    {
      by: "person",
      for: inMassachusetts,
      from: [massachusetts("590.011(A)")],
      id: "choking",
      who: {
        en: "A trainer in a method the state approved",
        es: "Alguien que enseña un método aprobado por el estado",
      },
      words: {
        en: "In Massachusetts restaurants above a number of seats, somebody there who can help a person who’s choking",
        es: "En restaurantes de Massachusetts con más de cierto número de asientos, alguien que sepa ayudar a quien se atraganta",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [
        {
          for: inMassachusetts,
          from: [massachusetts("590.011(C)(3)(a)")],
          kind: "says",
          months: 60,
        },
        { kind: "notRead" },
      ],
      first: [{ kind: "notRead" }],
      from: [massachusetts("590.002"), city("81.15(a)"), capital],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["food", "restaurantOrBar"] }],
      starts: [{ kind: "notRead" }],
      who: { en: "At least one person in charge", es: "Al menos una persona a cargo" },
    },
  ],
  id: "us-food-managers",
  languages: ["es"],
  name: {
    en: "Food safety: Massachusetts, New York City and Washington, D.C.",
    es: "Seguridad de los alimentos: Massachusetts, ciudad de Nueva York y Washington, D. C.",
  },
  online: [{ kind: "notRead" }],
  places: [MASSACHUSETTS, NEW_YORK_CITY, WASHINGTON_DC],
  proof: {
    keepFor: [{ kind: "notRead" }],
    keeps: [
      {
        fields: [],
        from: [massachusetts("590.002"), city("81.15(a)"), capital],
        kind: "says",
        words: {
          en: "That person’s certificate, where an inspector can see it.",
          es: "El certificado de esa persona, donde un inspector pueda verlo.",
        },
      },
    ],
  },
  subject: "food",
  texts: [MA_FOOD, NYC_FOOD, DC_FOOD],
  who: {
    from: [massachusetts("590.002"), city("81.15(a)"), capital],
    words: {
      en: "Places that make or serve food in Massachusetts, New York City and Washington, D.C. In New York City that person is there whenever food is being prepared.",
      es: "Lugares que preparan o sirven comida en Massachusetts, la ciudad de Nueva York y Washington, D. C. En la ciudad de Nueva York esa persona está siempre que se prepara comida.",
    },
  },
});
