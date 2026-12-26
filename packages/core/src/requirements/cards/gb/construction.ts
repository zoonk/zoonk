import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import { inBoth } from "./in-both";
import { UNITED_KINGDOM } from "./places";
import { SAFETY_COST, SAFETY_COST_TEXTS } from "./safety-cost";
import { BUILDING, BUILDING_NORTHERN_IRELAND } from "./texts/dangerous-work";

const regulation = inBoth(BUILDING, BUILDING_NORTHERN_IRELAND);
const READ = [BUILDING, BUILDING_NORTHERN_IRELAND];

export const gbConstruction: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: regulation("15(9)"),
      id: "induction",
      who: { en: "Whoever runs the site, or you when they don’t" },
      words: { en: "The site itself: its dangers, its rules, and what to do in an emergency" },
    },
    {
      by: "company",
      from: regulation("15(7)"),
      id: "skills",
      todo: { en: "Check that each person knows the job" },
      words: {
        en: "Checking that each person has the skills, knowledge, training and experience for the job, or is getting them",
      },
    },
  ],
  asksMore: silent(...READ),
  before: [silent(...READ)],
  cost: SAFETY_COST,
  groups: [
    {
      again: [silent(...READ)],
      first: [
        {
          countedFrom: "newRole",
          from: regulation("15(7)", "15(9)"),
          kind: "says",
          limits: [],
          words: { en: "When they come to each site." },
        },
      ],
      from: regulation("15(7)", "15(8)"),
      holds: [silent(...READ)],
      id: "on-site",
      lasts: [silent(...READ)],
      reaches: [{ does: ["buildingWork"] }],
      starts: [silent(...READ)],
      who: { en: "Everybody who works on the site" },
    },
  ],
  id: "gb-construction",
  languages: ["en"],
  name: { en: "Building sites" },
  online: [silent(...READ)],
  places: UNITED_KINGDOM,
  proof: { keepFor: [silent(...READ)], keeps: [silent(...READ)] },
  subject: "construction",
  texts: [...READ, ...SAFETY_COST_TEXTS],
  who: {
    from: regulation("2(1)", "15(8)"),
    words: {
      en: "Every company that builds, alters, repairs, decorates or knocks down buildings and other structures. The regulations name no card and no course, though a site may ask for one.",
    },
  },
});
