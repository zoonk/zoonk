import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NIH_ALCOHOL } from "./new-texts";
import { listOtherStates } from "./places";

const source = [{ article: "Responsible beverage service training", text: NIH_ALCOHOL.id }];

export const usAlcoholOtherStates: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: source,
      id: "course",
      words: {
        en: "Checking age, noticing who has had too much, and saying no",
        es: "Comprobar la edad, notar quién bebió de más, y decir que no",
      },
    },
  ],
  basis: "maybe",
  id: "us-alcohol-other-states",
  languages: ["es"],
  name: { en: "Serving alcohol", es: "Servir alcohol" },
  places: listOtherStates("CA", "DE", "OR", "WA"),
  subject: "alcohol",
  texts: [NIH_ALCOHOL],
  when: { words: { en: "Your state or city says.", es: "Lo dice tu estado o tu ciudad." } },
  who: {
    conditions: [{ work: ["alcohol"] }],
    from: source,
    people: { en: "Whoever serves alcohol", es: "Quien sirve alcohol" },
    words: {
      en: "We haven’t read the alcohol rules of every state. Some order this training by law, and we couldn’t open the law of Illinois. Ask whoever gave you your license.",
      es: "No leímos las reglas de alcohol de cada estado. Algunos piden esta capacitación por ley, y no pudimos abrir la de Illinois. Pregunta a quien te dio la licencia.",
    },
  },
});
