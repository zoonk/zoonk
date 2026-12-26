import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import { GREAT_BRITAIN } from "./places";
import { BRITISH_SAFETY_COST } from "./safety-cost";
import { FIRST_AID_REGULATIONS, HSE_FIRST_AID, HSE_FIRST_AID_PROVIDERS } from "./texts/first-aid";
import { SAFETY_ACT } from "./texts/safety";

const regulation = (article: string) => ({ article, text: FIRST_AID_REGULATIONS.id });
const agency = (article: string) => ({ article, text: HSE_FIRST_AID.id });
const providers = (article: string) => ({ article, text: HSE_FIRST_AID_PROVIDERS.id });

export const gbFirstAid: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [regulation("3(2)"), providers("3"), agency("74")],
      id: "course",
      who: { en: "A first aid school you checked, or your own qualified trainers" },
      words: {
        en: "First aid at work, the shorter course for emergencies, or another one that fits what your workplace needs",
      },
    },
    {
      by: "company",
      from: [agency("4"), agency("7")],
      id: "assessment",
      todo: { en: "Work out what your workplace needs" },
      words: {
        en: "A look at what your workplace needs. When that’s no first-aider, somebody still has to be in charge of the kit and of calling for help",
      },
    },
    {
      by: "company",
      from: [regulation("4")],
      id: "tell-people",
      todo: { en: "Tell everybody who and where" },
      words: { en: "Telling everybody who the first-aiders are and where the kit is" },
    },
    {
      by: "company",
      from: [providers("5")],
      id: "school",
      todo: { en: "Check the school before you book" },
      words: { en: "Checking the school before you book it. It’s the safety agency’s guidance" },
    },
  ],
  asksMore: silent(FIRST_AID_REGULATIONS),
  before: [
    {
      from: [agency("4"), providers("3")],
      kind: "says",
      words: { en: "Your look at what first aid your workplace needs: it says which course" },
    },
  ],
  cost: BRITISH_SAFETY_COST,
  groups: [
    {
      again: [
        {
          from: [agency("75")],
          kind: "says",
          months: "companySets",
          words: {
            en: "A short refresher every year, strongly recommended by the safety agency. No law asks for it.",
          },
        },
      ],
      first: [
        {
          countedFrom: "newRole",
          from: [regulation("3(2)")],
          kind: "says",
          limits: [{ days: 0 }],
          words: { en: "Before they count as a first-aider." },
        },
      ],
      from: [regulation("3(2)")],
      holds: [
        {
          from: [agency("74")],
          kind: "says",
          months: 36,
          words: {
            en: "Every certificate is good for 3 years, says the safety agency’s guidance. Book the next course before it runs out.",
          },
        },
      ],
      id: "first-aider",
      lasts: [
        {
          from: [providers("Checklist")],
          kind: "says",
          minutes: "companySets",
          words: {
            en: "At least 18 hours over 3 days for first aid at work, or 6 hours for emergencies, says the safety agency.",
          },
        },
      ],
      starts: [silent(FIRST_AID_REGULATIONS)],
      who: { en: "The people you choose as first-aiders" },
    },
  ],
  id: "gb-first-aid",
  languages: ["en"],
  name: { en: "First aid" },
  online: [
    {
      from: [agency("62")],
      kind: "says",
      words: {
        en: "In part. A school may teach some of it on a screen, with enough class time to practise and be checked.",
      },
    },
  ],
  places: GREAT_BRITAIN,
  proof: {
    keepFor: [
      {
        after: "training",
        from: [agency("66")],
        kind: "says",
        words: {
          en: "If you keep training records, at least 3 years after the assessment. It’s guidance, not law.",
        },
        years: 3,
      },
    ],
    keeps: [
      {
        fields: ["content", "date", "personName"],
        from: [agency("68")],
        kind: "says",
        words: {
          en: "The certificate: the school, the course, the person and the 3 years it’s good for.",
        },
      },
    ],
  },
  subject: "firstAid",
  texts: [FIRST_AID_REGULATIONS, HSE_FIRST_AID, HSE_FIRST_AID_PROVIDERS, SAFETY_ACT],
  who: {
    from: [regulation("3(2)"), regulation("3(4)"), agency("7"), agency("70")],
    leavesOut: [
      {
        from: [{ article: "70", text: HSE_FIRST_AID.id }],
        words: { en: "Doctors, nurses and paramedics who can show their first aid is up to date" },
      },
    ],
    line: [{ words: { en: "Where your look at first aid says you need trained people" } }],
    words: {
      en: "Every employer has to look at what first aid its workplace needs. When that calls for trained first-aiders, they take this. A small, low-risk workplace may only need somebody in charge of the kit and of calling for help.",
    },
  },
});
