import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { listOtherStates } from "./places";
import { NIH_ALCOHOL } from "./texts/federal";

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
      reaches: [{ does: ["alcohol"] }],
      starts: [{ kind: "notRead" }],
      who: { en: "Whoever serves alcohol", es: "Quien sirve alcohol" },
    },
  ],
  id: "us-alcohol-other-states",
  languages: ["es"],
  name: { en: "Serving alcohol", es: "Servir alcohol" },
  online: [{ kind: "notRead" }],
  places: listOtherStates("CA", "DE", "OR", "WA"),
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "alcohol",
  texts: [NIH_ALCOHOL],
  who: {
    from: source,
    words: {
      en: "We haven’t read the alcohol rules of every state. Some order this training by law. Illinois does, and we couldn’t open its law. Ask whoever gave you your license.",
      es: "No leímos las reglas de alcohol de cada estado. Algunos piden esta capacitación por ley. Illinois la pide, y no pudimos abrir su ley. Pregunta a quien te dio la licencia.",
    },
  },
});
