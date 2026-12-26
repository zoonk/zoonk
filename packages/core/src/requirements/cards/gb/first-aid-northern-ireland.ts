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
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "notRead" }],
      first: [{ kind: "notRead" }],
      from: [{ article: "First-aiders", text: FIRST_AID_NORTHERN_IRELAND.id }],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ is: { needsFirstAiders: true } }],
      starts: [{ kind: "notRead" }],
      who: { en: "The people you choose as first-aiders" },
    },
  ],
  id: "gb-first-aid-northern-ireland",
  languages: ["en"],
  name: { en: "First aid in Northern Ireland" },
  online: [{ kind: "notRead" }],
  places: [{ country: "GB", region: "NIR" }],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "firstAid",
  texts: [FIRST_AID_NORTHERN_IRELAND],
  who: {
    from: [{ article: "First-aiders", text: FIRST_AID_NORTHERN_IRELAND.id }],
    words: {
      en: "Every employer has to look at what first aid its workplace needs. A small, low-risk one may only need somebody in charge of the kit and of calling for help, who needs no training.",
    },
  },
});
