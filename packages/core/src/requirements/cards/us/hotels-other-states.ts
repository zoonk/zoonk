import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { DHS_HOTELS } from "./new-texts";
import { listOtherStates } from "./places";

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
  basis: "maybe",
  id: "us-hotels-other-states",
  languages: ["es"],
  name: { en: "Human trafficking, for hotels", es: "Trata de personas, para hoteles" },
  places: listOtherStates("CA", "FL", "MD", "MN", "NY", "VA"),
  subject: "hotelTrafficking",
  texts: [DHS_HOTELS],
  when: { words: { en: "Your state says.", es: "Lo dice tu estado." } },
  who: {
    conditions: [{ work: ["hotel"] }],
    from: source,
    people: { en: "Hotel and motel staff", es: "El personal del hotel o motel" },
    words: {
      en: "More states order it than the ones we read. We couldn’t open the laws of Connecticut, Rhode Island and Texas. Ask whoever gave you your license.",
      es: "Más estados la piden que los que leímos. No pudimos abrir las leyes de Connecticut, Rhode Island y Texas. Pregunta a quien te dio la licencia.",
    },
  },
});
