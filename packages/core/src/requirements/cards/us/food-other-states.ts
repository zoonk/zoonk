import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { FDA_STATE_CODES } from "./new-texts";
import { listOtherStates } from "./places";

const source = [{ article: "Your state’s page", text: FDA_STATE_CODES.id }];

export const usFoodOtherStates: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: source,
      id: "course",
      words: {
        en: "Food safety, for one person in charge or for everybody: your state, county or city says which",
        es: "Seguridad de los alimentos, para una persona a cargo o para todos: lo dice tu estado, condado o ciudad",
      },
    },
  ],
  basis: "maybe",
  id: "us-food-other-states",
  languages: ["es"],
  name: { en: "Food safety", es: "Seguridad de los alimentos" },
  places: listOtherStates("CA", "DC", "FL", "IL", "MA", "OR", "WA"),
  subject: "food",
  texts: [FDA_STATE_CODES],
  when: {
    words: { en: "Your state, county or city says.", es: "Lo dice tu estado, condado o ciudad." },
  },
  who: {
    conditions: [{ work: ["foodService", "restaurantOrBar"] }],
    from: source,
    people: {
      en: "One person in charge, or everybody",
      es: "Una persona a cargo, o todo el personal",
    },
    words: {
      en: "We haven’t read the food rules of every state. Many ask for training, and some leave it to the county or the city. Ask your local health department.",
      es: "No leímos las reglas de alimentos de cada estado. Muchos piden capacitación, y algunos lo dejan al condado o a la ciudad. Pregunta en tu departamento de salud local.",
    },
  },
});
