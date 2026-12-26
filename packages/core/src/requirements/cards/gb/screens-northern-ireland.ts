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
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "silent", read: [SCREENS_NORTHERN_IRELAND.id] }],
      first: [{ kind: "notRead" }],
      from: [{ article: "What must I do as an employer?", text: SCREENS_NORTHERN_IRELAND.id }],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["office", "callCenter"] }],
      starts: [{ kind: "notRead" }],
      who: { en: "Whoever works on a screen every day" },
    },
  ],
  id: "gb-screens-northern-ireland",
  languages: ["en"],
  name: { en: "Working on a screen in Northern Ireland" },
  online: [{ kind: "notRead" }],
  places: [{ country: "GB", region: "NIR" }],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "deskWork",
  texts: [SCREENS_NORTHERN_IRELAND],
  who: {
    from: [{ article: "What must I do as an employer?", text: SCREENS_NORTHERN_IRELAND.id }],
    words: {
      en: "Every company in Northern Ireland whose people work on a screen for an hour or more at a time, at home too.",
    },
  },
});
