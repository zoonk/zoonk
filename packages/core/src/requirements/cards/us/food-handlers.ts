import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { CA_FOOD, CA_FOOD_MANAGER, FL_FOOD, IL_FOOD, OR_FOOD, WA_FOOD } from "./new-texts";
import { CALIFORNIA, FLORIDA, ILLINOIS, OREGON, WASHINGTON_STATE } from "./places";

const california = (article: string) => ({ article, text: CA_FOOD.id });
const florida = (article: string) => ({ article, text: FL_FOOD.id });
const washington = (article: string) => ({ article, text: WA_FOOD.id });
const illinois = { article: "Training for food handlers", text: IL_FOOD.id };
const oregon = { article: "Food handler card", text: OR_FOOD.id };

export const usFoodHandlers: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [california("(b)(3)"), florida("(1)"), illinois, oregon, washington("69.06.010")],
      id: "course",
      words: {
        en: "Handling food safely: clean hands, right temperatures, no mixing of raw and cooked, and allergies",
        es: "Manejar alimentos sin riesgo: manos limpias, temperaturas correctas, no mezclar crudo y cocido, y alergias",
      },
    },
    {
      by: "company",
      from: [california("(g)"), florida("(6)(a)"), washington("69.06.010")],
      id: "cards",
      keptAs: "record",
      todo: { en: "Keep everybody’s card", es: "Guardar la tarjeta de cada persona" },
      words: {
        en: "Everybody’s card or certificate, ready for an inspection",
        es: "La tarjeta o el certificado de cada persona, a mano para una inspección",
      },
    },
    {
      by: "person",
      for: { places: [CALIFORNIA] },
      from: [{ article: "(a)", text: CA_FOOD_MANAGER.id }],
      id: "manager",
      who: { en: "A certifier the state accepts", es: "Una entidad que el estado acepta" },
      words: {
        en: "In California, one person who also passed the food safety exam",
        es: "En California, una persona que además aprobó el examen de seguridad alimentaria",
      },
    },
  ],
  id: "us-food-handlers",
  languages: ["es"],
  name: { en: "Food safety", es: "Seguridad de los alimentos" },
  online: {
    from: [california("(b)(2)"), florida("(1)"), illinois, oregon],
    words: {
      en: "Often, from a provider the state accepts, since it’s their card that counts.",
      es: "A menudo, con un proveedor que el estado acepta, porque lo que cuenta es su tarjeta.",
    },
  },
  places: [CALIFORNIA, FLORIDA, ILLINOIS, OREGON, WASHINGTON_STATE],
  proof: {
    words: {
      en: "Everybody’s card or certificate, where an inspector can see it.",
      es: "La tarjeta o el certificado de cada persona, donde un inspector pueda verlo.",
    },
  },
  subject: "food",
  texts: [CA_FOOD, CA_FOOD_MANAGER, FL_FOOD, IL_FOOD, OR_FOOD, WA_FOOD],
  when: {
    again: [
      { for: { places: [WASHINGTON_STATE] }, from: [washington("69.06.010")], months: 24 },
      { from: [california("(a)(2)"), florida("(5)"), illinois, oregon], months: 36 },
    ],
    first: [
      { countedFrom: "newRole", days: 60, for: { places: [FLORIDA] }, from: [florida("(5)")] },
      {
        countedFrom: "newRole",
        days: 14,
        for: { places: [WASHINGTON_STATE] },
        from: [washington("69.06.050")],
      },
      { countedFrom: "newRole", days: 30, from: [california("(a)(1)"), illinois, oregon] },
    ],
    words: {
      en: "Within 30 days, and every 3 years. In Florida within 60 days. In Washington State within 14, and the first card lasts 2 years.",
      es: "En 30 días, y cada 3 años. En Florida en 60 días. En el estado de Washington en 14, y la primera tarjeta dura 2 años.",
    },
  },
  who: {
    conditions: [{ work: ["foodService", "restaurantOrBar"] }],
    from: [california("(a)(1)"), florida("(5)"), illinois, oregon, washington("69.06.010")],
    people: { en: "Everybody who prepares or serves food", es: "Quien prepara o sirve comida" },
    words: {
      en: "Restaurants, cafes and other places that make or serve food in California, Florida, Illinois, Oregon and Washington State. Some counties have a card of their own.",
      es: "Restaurantes, cafés y otros lugares que preparan o sirven comida en California, Florida, Illinois, Oregon y el estado de Washington. Algunos condados tienen su propia tarjeta.",
    },
  },
});
