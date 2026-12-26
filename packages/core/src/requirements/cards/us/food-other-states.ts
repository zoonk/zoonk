import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NEW_YORK_CITY, listOtherStates } from "./places";
import { FDA_STATE_CODES } from "./texts/federal";
import { NYC_FOOD } from "./texts/new-york";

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
  asksMore: { kind: "notRead" },
  basis: "maybe",
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "notRead" }],
      first: [{ kind: "notRead" }],
      from: source,
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["food"] }],
      starts: [{ kind: "notRead" }],
      who: {
        en: "One person in charge, or everybody",
        es: "Una persona a cargo, o todo el personal",
      },
    },
  ],
  id: "us-food-other-states",
  languages: ["es"],
  name: { en: "Food safety", es: "Seguridad de los alimentos" },
  online: [{ kind: "notRead" }],
  places: listOtherStates("CA", "DC", "FL", "IL", "MA", "OR", "TX", "WA"),
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "food",
  texts: [FDA_STATE_CODES, NYC_FOOD],
  who: {
    except: [
      {
        for: { places: [NEW_YORK_CITY] },
        from: [{ article: "81.15(a)", text: NYC_FOOD.id }],
        words: {
          en: "New York City, whose own rule we read",
          es: "La ciudad de Nueva York, cuya propia regla leímos",
        },
      },
    ],
    from: source,
    words: {
      en: "We haven’t read the food rules of every state. Many ask for training, and some leave it to the county or the city. Ask your local health department.",
      es: "No leímos las reglas de alimentos de cada estado. Muchos piden capacitación, y algunos lo dejan al condado o a la ciudad. Pregunta en tu departamento de salud local.",
    },
  },
});
