import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { DC_FOOD, MA_FOOD, NYC_FOOD } from "./new-texts";
import { MASSACHUSETTS, NEW_YORK_CITY, WASHINGTON_DC } from "./places";

const massachusetts = (article: string) => ({ article, text: MA_FOOD.id });
const city = (article: string) => ({ article, text: NYC_FOOD.id });
const capital = { article: "Certified food protection manager", text: DC_FOOD.id };
const inMassachusetts = { places: [MASSACHUSETTS] };

export const usFoodManagers: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [massachusetts("590.002"), city("81.15(a)"), capital],
      id: "exam",
      who: {
        en: "A school or certifier the place accepts",
        es: "Una escuela o entidad que el lugar acepta",
      },
      words: {
        en: "A course and an exam on food safety, for whoever is in charge",
        es: "Un curso y un examen de seguridad alimentaria, para quien está a cargo",
      },
    },
    {
      by: "person",
      for: inMassachusetts,
      from: [massachusetts("590.011(C)")],
      id: "allergies",
      who: { en: "A program the state recognizes", es: "Un programa que el estado reconoce" },
      words: {
        en: "In Massachusetts, food allergies: a certificate for that person, and training for everybody by their job",
        es: "En Massachusetts, alergias alimentarias: un certificado para esa persona, y capacitación para todos según su puesto",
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
  id: "us-food-managers",
  languages: ["es"],
  name: {
    en: "Food safety: Massachusetts, New York City and Washington, D.C.",
    es: "Seguridad de los alimentos: Massachusetts, ciudad de Nueva York y Washington, D. C.",
  },
  places: [MASSACHUSETTS, NEW_YORK_CITY, WASHINGTON_DC],
  proof: {
    words: {
      en: "That person’s certificate, where an inspector can see it.",
      es: "El certificado de esa persona, donde un inspector pueda verlo.",
    },
  },
  subject: "food",
  texts: [MA_FOOD, NYC_FOOD, DC_FOOD],
  when: {
    again: [{ for: inMassachusetts, from: [massachusetts("590.011(C)(3)(a)")], months: 60 }],
    words: {
      en: "Before being in charge. In Massachusetts, the allergy certificate lasts 5 years.",
      es: "Antes de estar a cargo. En Massachusetts, el certificado de alergias dura 5 años.",
    },
  },
  who: {
    conditions: [{ work: ["foodService", "restaurantOrBar"] }],
    from: [massachusetts("590.002"), city("81.15(a)"), capital],
    people: { en: "At least one person in charge", es: "Al menos una persona a cargo" },
    words: {
      en: "Places that make or serve food in Massachusetts, New York City and Washington, D.C. In New York City that person is there whenever food is being prepared.",
      es: "Lugares que preparan o sirven comida en Massachusetts, la ciudad de Nueva York y Washington, D. C. En la ciudad de Nueva York esa persona está siempre que se prepara comida.",
    },
  },
});
