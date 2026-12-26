import { type LawGroup, type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import { ENGLAND } from "./places";
import { DISABILITY_CODE, HEALTH_AND_CARE_ACT } from "./texts/care";

const act = (article: string) => ({ article, text: HEALTH_AND_CARE_ACT.id });
const code = (article: string) => ({ article, text: DISABILITY_CODE.id });

const shared = {
  again: [
    {
      from: [code("Procurement")],
      kind: "says",
      months: 36,
      words: {
        en: "At least every 3 years. It’s the government’s code: the Act itself gives no number.",
      },
    },
  ],
  first: [silent(HEALTH_AND_CARE_ACT, DISABILITY_CODE)],
  holds: [silent(HEALTH_AND_CARE_ACT, DISABILITY_CODE)],
  starts: [
    {
      from: [code("Procurement")],
      kind: "says",
      words: { en: "Their job changes, or they need to know more" },
    },
  ],
} satisfies Partial<LawGroup>;

export const gbDisabilityAwareness: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [code("Standard 1"), code("Standard 3")],
      id: "basics",
      words: {
        en: "What learning disability and autism are, and how to talk with and help each person",
      },
    },
    {
      by: "person",
      for: { groups: ["others"] },
      from: [code("Standard 3"), code("Standard 3, guidance")],
      id: "live",
      who: { en: "A person with a learning disability and an autistic person" },
      words: { en: "At least 1 hour live, which can be online" },
    },
    {
      by: "person",
      for: { groups: ["carers"] },
      from: [code("Standard 3"), code("Standard 3, guidance")],
      id: "day",
      who: { en: "People with a learning disability and autistic people" },
      words: { en: "At least 1 day, in person" },
    },
    {
      by: "company",
      from: [code("The 4 standards")],
      id: "standards",
      todo: { en: "Check that the course meets the code" },
      words: { en: "A course that meets the code’s 4 standards" },
    },
    {
      by: "company",
      from: [code("Record keeping")],
      id: "record",
      keptAs: "record",
      todo: { en: "Keep a record of who took it" },
      words: { en: "A record of who took it" },
    },
  ],
  asksMore: silent(HEALTH_AND_CARE_ACT, DISABILITY_CODE),
  before: [silent(HEALTH_AND_CARE_ACT, DISABILITY_CODE)],
  cost: [
    {
      from: [code("Enforcement"), code("Who the code is for")],
      kind: "says",
      words: {
        en: "The Care Quality Commission can act on your registration. Whoever does it another way than the code has to give it good reasons",
      },
    },
  ],
  groups: [
    {
      ...shared,
      from: [act("181(2)"), code("Standard 3"), code("annex A, care homes")],
      id: "carers",
      lasts: [
        {
          from: [code("Standard 3")],
          kind: "says",
          minutes: 90,
          words: { en: "At least 90 minutes on a screen, and then at least 1 day in person." },
        },
      ],
      who: { en: "Whoever gives care, meets the people you care for or decides about their care" },
    },
    {
      ...shared,
      from: [act("181(2)"), code("Standard 3"), code("annex A, care homes")],
      id: "others",
      lasts: [
        {
          from: [code("Standard 3")],
          kind: "says",
          minutes: 90,
          words: { en: "At least 90 minutes on a screen, and then at least 1 hour live." },
        },
      ],
      who: { en: "Everybody else who works there, such as whoever does the laundry or the garden" },
    },
  ],
  id: "gb-disability-awareness",
  languages: ["en"],
  name: { en: "Learning disability and autism" },
  online: [
    {
      from: [code("Standard 3"), code("Standard 3, guidance")],
      kind: "says",
      words: {
        en: "In part. The first 90 minutes are on a screen, and the live hour can be online. The day for whoever gives care is in person.",
      },
    },
  ],
  places: [ENGLAND],
  proof: {
    keepFor: [silent(HEALTH_AND_CARE_ACT, DISABILITY_CODE)],
    keeps: [
      {
        fields: ["personName"],
        from: [code("Record keeping")],
        kind: "says",
        words: { en: "Who took it, in the staff records you already keep." },
      },
    ],
  },
  subject: "disabilityAwareness",
  texts: [HEALTH_AND_CARE_ACT, DISABILITY_CODE],
  who: {
    from: [act("181(2)"), act("181(4)")],
    line: [{ words: { en: "Everybody registered with the Care Quality Commission" } }],
    words: {
      en: "Clinics, dentists, care homes, care at home and others in England registered with the Care Quality Commission. The Act asks for training that fits each person’s job. How long it is and how often comes from the government’s code of practice.",
    },
  },
  work: ["careForPeople", "healthCare"],
});
