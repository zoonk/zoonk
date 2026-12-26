import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { SCREENS_NORTHERN_IRELAND } from "./new-texts";

export const gbScreensNorthernIreland: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "What must I do as an employer?", text: SCREENS_NORTHERN_IRELAND.id }],
      id: "course",
      words: {
        en: "Setting up the desk and the screen, taking breaks, and avoiding pain and tired eyes",
      },
    },
  ],
  id: "gb-screens-northern-ireland",
  languages: ["en"],
  name: { en: "Working on a screen in Northern Ireland" },

  places: [{ country: "GB", region: "NIR" }],

  subject: "deskWork",
  texts: [SCREENS_NORTHERN_IRELAND],

  when: { words: { en: "The safety agency gives no interval." } },
  who: {
    conditions: [{ work: ["office", "callCenter"] }],
    from: [{ article: "What must I do as an employer?", text: SCREENS_NORTHERN_IRELAND.id }],
    people: { en: "Whoever works on a screen every day" },
    words: {
      en: "Every company in Northern Ireland whose people work on a screen for an hour or more at a time, at home too.",
    },
  },
});
