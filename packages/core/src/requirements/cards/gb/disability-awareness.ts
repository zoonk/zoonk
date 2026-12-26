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
  id: "gb-disability-awareness",
  languages: ["en"],
  name: { en: "Learning disability and autism" },
  online: {
    from: [{ article: "181", text: HEALTH_AND_CARE_ACT.id }],
    words: {
      en: "In part. The Act leaves it to a code of practice to say what has to be in person.",
    },
  },
  places: [{ country: "GB", region: "ENG" }],

  subject: "disabilityAwareness",
  texts: [HEALTH_AND_CARE_ACT],

  when: {
    words: { en: "The Act gives no interval, and the government’s code of practice says more." },
  },
  who: {
    conditions: [{ company: "registeredWithCqc" }],
    from: [{ article: "181", text: HEALTH_AND_CARE_ACT.id }],
    people: { en: "Everybody who works there, reception too" },
    words: {
      en: "Clinics, dentists, care homes and other providers in England registered with the Care Quality Commission.",
    },
  },
});
