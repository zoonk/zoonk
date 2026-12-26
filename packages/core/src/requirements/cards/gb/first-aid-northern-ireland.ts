import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { FIRST_AID_NORTHERN_IRELAND } from "./new-texts";

export const gbFirstAidNorthernIreland: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [{ article: "First-aiders", text: FIRST_AID_NORTHERN_IRELAND.id }],
      id: "course",
      who: { en: "A first aid school" },
      words: { en: "First aid at the level your look at the workplace calls for" },
    },
  ],
  id: "gb-first-aid-northern-ireland",
  languages: ["en"],
  name: { en: "First aid in Northern Ireland" },

  places: [{ country: "GB", region: "NIR" }],

  subject: "firstAid",
  texts: [FIRST_AID_NORTHERN_IRELAND],

  when: { words: { en: "Ask the school when the certificate runs out." } },
  who: {
    conditions: [{ company: "needsFirstAiders" }],
    from: [{ article: "First-aiders", text: FIRST_AID_NORTHERN_IRELAND.id }],
    people: { en: "The people you choose as first-aiders" },
    words: {
      en: "Every employer has to look at what first aid its workplace needs. A small, low-risk one may only need somebody in charge of the kit and of calling for help, who needs no training.",
    },
  },
});
