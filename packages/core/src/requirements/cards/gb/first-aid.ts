import { type InPersonRequirement } from "../../requirement-contract";
import { GREAT_BRITAIN } from "./places";
import { HSE_FIRST_AID, HSE_FIRST_AID_PROVIDERS } from "./texts";

const source = (article: string) => ({ article, text: HSE_FIRST_AID.id });
const providers = (article: string) => ({ article, text: HSE_FIRST_AID_PROVIDERS.id });

const COURSE = [providers("3; Table 1")];
const TEACHER = { en: "A first aid school you checked, or your own qualified trainers" };

export const gbFirstAid: InPersonRequirement = {
  asks: [
    {
      by: "person",
      from: COURSE,
      id: "course",
      who: TEACHER,
      words: {
        en: "First aid at work, or the shorter course for emergencies: your look at the workplace says which",
      },
    },
    {
      by: "company",
      from: [providers("1 and 3")],
      id: "assessment",
      todo: { en: "Work out what your workplace needs" },
      words: { en: "A look at what your workplace needs: how many first-aiders, and what kit" },
    },
    {
      by: "company",
      from: [providers("5 and 12")],
      id: "school",
      todo: { en: "Check the school before you book" },
      words: { en: "Checking the school before you book it" },
    },
  ],
  basis: "law",
  check: [],
  id: "gb-first-aid",
  languages: ["en"],
  name: { en: "First aid" },
  needs: [],
  notice: [],
  offeredIn: [],
  online: {
    from: [source("62")],
    words: {
      en: "In part. A school may teach some of it on a screen, with enough class time to practice and be checked in person.",
    },
  },
  places: GREAT_BRITAIN,
  proof: {
    keep: [],
    shows: [{ fields: ["content", "date", "personName"], from: [source("68")] }],
    words: {
      en: "The school’s certificate: its name, the course, the person and the 3 years it’s good for.",
    },
  },
  subject: "firstAid",
  texts: [HSE_FIRST_AID, HSE_FIRST_AID_PROVIDERS],
  time: {
    minimum: [],
    words: {
      en: "18 hours over 3 days for first aid at work, 12 over 2 days to renew it, and 6 in one day for the emergency course.",
    },
  },
  when: {
    again: [{ from: [source("74")], months: 36 }],
    first: [],
    onChange: [],
    words: {
      en: "Every 3 years, before the certificate runs out. The safety agency strongly recommends a short refresher every year.",
    },
  },
  who: {
    conditions: [{ company: "needsFirstAiders", roles: ["firstAider"] }],
    from: [providers("1 and 3")],
    people: { en: "The people you choose as first-aiders" },
    words: {
      en: "Every employer has to look at what first aid its workplace needs. When that calls for trained first-aiders, they take this. A small, low-risk workplace may only need somebody in charge of the kit and of calling for help.",
    },
  },
};
