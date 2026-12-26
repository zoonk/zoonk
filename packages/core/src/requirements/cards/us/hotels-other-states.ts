import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { listOtherStates } from "./places";
import { DHS_HOTELS } from "./texts/federal";

const source = [{ article: "Blue Campaign", text: DHS_HOTELS.id }];

export const usHotelsOtherStates: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: source,
      id: "course",
      words: {
        en: "Noticing human trafficking in a hotel, and who to tell",
        es: "Notar la trata de personas en un hotel, y a quién avisar",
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
      reaches: [{ does: ["hotel"] }],
      starts: [{ kind: "notRead" }],
      who: { en: "Hotel and motel staff", es: "El personal del hotel o motel" },
    },
  ],
  id: "us-hotels-other-states",
  languages: ["es"],
  name: { en: "Human trafficking, for hotels", es: "Trata de personas, para hoteles" },
  online: [{ kind: "notRead" }],
  places: listOtherStates("CA", "FL", "MD", "MN", "NY", "TX", "VA"),
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "hotelTrafficking",
  texts: [DHS_HOTELS],
  who: {
    from: source,
    words: {
      en: "More states order it than the ones we read. Connecticut’s and Rhode Island’s laws didn’t open for us, so we can’t say what they ask, for rentals by the night either. Ask whoever gave you your license.",
      es: "Más estados la piden que los que leímos. Las leyes de Connecticut y Rhode Island no se nos abrieron, así que no podemos decir qué piden, tampoco para alquileres por noche. Pregunta a quien te dio la licencia.",
    },
  },
});
