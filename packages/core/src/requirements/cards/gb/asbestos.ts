import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { ASBESTOS, ASBESTOS_NORTHERN_IRELAND } from "./new-texts";
import { UNITED_KINGDOM } from "./places";

export const gbAsbestos: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [
        { article: "10(1)", text: ASBESTOS.id },
        {
          article: "Training and information for work involving asbestos",
          text: ASBESTOS_NORTHERN_IRELAND.id,
        },
      ],
      id: "aware",
      words: { en: "Where asbestos hides, why it’s dangerous, and stopping before touching it" },
    },
    {
      by: "person",
      from: [{ article: "10(1)", text: ASBESTOS.id }],
      id: "work",
      who: { en: "A specialist trainer" },
      words: { en: "Working with it, for whoever has to" },
    },
  ],
  id: "gb-asbestos",
  languages: ["en"],
  name: { en: "Asbestos" },

  places: UNITED_KINGDOM,

  subject: "asbestos",
  texts: [ASBESTOS, ASBESTOS_NORTHERN_IRELAND],

  when: { words: { en: "At regular intervals. The regulations don’t say how long." } },
  who: {
    conditions: [{ work: ["construction"] }],
    from: [
      { article: "10(1)", text: ASBESTOS.id },
      {
        article: "Training and information for work involving asbestos",
        text: ASBESTOS_NORTHERN_IRELAND.id,
      },
    ],
    people: { en: "Whoever could disturb it, and whoever supervises them" },
    words: {
      en: "Companies that build, repair or fit things in older buildings, where asbestos may be in the walls, ceilings or pipes.",
    },
  },
});
