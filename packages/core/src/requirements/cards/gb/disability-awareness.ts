import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { HEALTH_AND_CARE_ACT } from "./new-texts";

export const gbDisabilityAwareness: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "181", text: HEALTH_AND_CARE_ACT.id }],
      id: "course",
      words: {
        en: "Understanding learning disability and autism, as far as each person’s job needs",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "silent", read: [HEALTH_AND_CARE_ACT.id] }],
      first: [{ kind: "notRead" }],
      from: [{ article: "181", text: HEALTH_AND_CARE_ACT.id }],
      holds: [{ kind: "notRead" }],
      id: "everybody",
      isEveryone: true,
      lasts: [{ kind: "notRead" }],
      reaches: [{ is: { registeredWithCqc: true } }],
      starts: [{ kind: "notRead" }],
      who: { en: "Everybody who works there, reception too" },
    },
  ],
  id: "gb-disability-awareness",
  languages: ["en"],
  name: { en: "Learning disability and autism" },
  online: [
    {
      from: [{ article: "181", text: HEALTH_AND_CARE_ACT.id }],
      kind: "says",
      words: {
        en: "In part. The Act leaves it to a code of practice to say what has to be in person.",
      },
    },
  ],
  places: [{ country: "GB", region: "ENG" }],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "disabilityAwareness",
  texts: [HEALTH_AND_CARE_ACT],
  who: {
    from: [{ article: "181", text: HEALTH_AND_CARE_ACT.id }],
    words: {
      en: "Clinics, dentists, care homes and other providers in England registered with the Care Quality Commission.",
    },
  },
});
