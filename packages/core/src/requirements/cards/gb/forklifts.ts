import { type LawGroup, type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import { inBoth } from "./in-both";
import { UNITED_KINGDOM } from "./places";
import { SAFETY_COST, SAFETY_COST_TEXTS } from "./safety-cost";
import { HSENI_TRAINING } from "./texts/safety";
import { HSE_LIFT_TRUCKS, WORK_EQUIPMENT, WORK_EQUIPMENT_NORTHERN_IRELAND } from "./texts/work";

const law = inBoth(WORK_EQUIPMENT, WORK_EQUIPMENT_NORTHERN_IRELAND);
const source = (article: string) => ({ article, text: HSE_LIFT_TRUCKS.id });
const OUTSIDE = { article: "Who should deliver the training?", text: HSENI_TRAINING.id };
const READ = [WORK_EQUIPMENT, WORK_EQUIPMENT_NORTHERN_IRELAND];

/** Whoever teaches it, whom Northern Ireland wants from outside. */
const TAUGHT_BY = {
  alsoIn: [
    {
      places: [{ country: "GB", region: "NIR" }],
      who: { en: "In Northern Ireland the safety agency says only from outside" },
    },
  ],
  who: {
    en: "An instructor trained and experienced on that kind of truck, from your company or from outside",
  },
};

const shared = { holds: [silent(...READ)] } satisfies Partial<LawGroup>;

export const gbForklifts: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      for: { groups: ["forklift-driver"] },
      from: [
        ...law("9(1)"),
        source("Basic training"),
        source("Testing"),
        source("Choosing instructors"),
        OUTSIDE,
      ],
      id: "basic",
      ...TAUGHT_BY,
      words: { en: "Driving the truck safely, learned away from the job, with a test at the end" },
    },
    {
      by: "person",
      for: { groups: ["forklift-driver"] },
      from: [...law("9(1)"), source("Specific job training")],
      id: "job",
      ...TAUGHT_BY,
      words: { en: "Your own trucks, loads, places and site rules" },
    },
    {
      by: "person",
      for: { groups: ["forklift-driver"] },
      from: [source("Familiarisation training")],
      id: "supervised",
      who: { en: "Somebody who knows the work, close by" },
      words: { en: "The first days on the job, closely supervised" },
    },
    {
      by: "person",
      for: { groups: ["supervisors"] },
      from: [...law("9(2)"), source("Supervisors")],
      id: "supervisor",
      who: { en: "Somebody who knows the trucks" },
      words: { en: "Telling safe driving from unsafe. They don’t need the whole driver’s course" },
    },
    {
      by: "company",
      from: [source("Authorisation")],
      id: "authorization",
      todo: { en: "Write each driver’s authorisation" },
      words: { en: "A written authorisation for each kind of truck a person may drive" },
    },
    {
      by: "company",
      from: [source("Monitoring and assessment")],
      id: "watching",
      todo: { en: "Check how drivers do" },
      words: { en: "Checking how drivers do, at reasonable intervals" },
    },
  ],
  asksMore: silent(HSE_LIFT_TRUCKS),
  before: [silent(...READ)],
  cost: SAFETY_COST,
  groups: [
    {
      ...shared,
      again: [
        {
          from: [source("Refresher training")],
          kind: "says",
          months: "companySets",
          words: { en: "No time is set. The safety agency says 3 to 5 years could be yours." },
        },
      ],
      first: [
        {
          countedFrom: "newRole",
          from: [...law("9(1)"), source("Authorisation")],
          kind: "says",
          limits: [{ days: 0 }],
          words: { en: "Before driving one without close supervision." },
        },
      ],
      from: [...law("9(1)"), source("Introduction")],
      id: "forklift-driver",
      lasts: [
        {
          from: [source("Basic training")],
          kind: "says",
          minutes: "companySets",
          words: {
            en: "No time is set. Somebody who never drove one typically takes 3 to 5 days, says the safety agency.",
          },
        },
      ],
      starts: [
        {
          from: [source("Refresher training")],
          kind: "says",
          words: { en: "After a long break, an accident, a near miss or unsafe driving" },
        },
        {
          from: [source("Refresher training"), source("Conversion training")],
          kind: "says",
          words: { en: "When the work, the place or the kind of truck changes" },
        },
      ],
      who: { en: "Whoever drives one, even now and then" },
    },
    {
      ...shared,
      again: [silent(...READ, HSE_LIFT_TRUCKS)],
      first: [silent(...READ, HSE_LIFT_TRUCKS)],
      from: [...law("9(2)"), source("The law"), source("Supervisors")],
      id: "supervisors",
      lasts: [silent(...READ, HSE_LIFT_TRUCKS)],
      starts: [silent(...READ, HSE_LIFT_TRUCKS)],
      who: { en: "Whoever supervises the drivers" },
    },
  ],
  id: "gb-forklifts",
  languages: ["en"],
  name: { en: "Lift trucks" },
  online: [
    {
      from: [source("Basic training"), source("Familiarisation training"), source("Testing")],
      kind: "says",
      words: {
        en: "Driving, no. It’s learned and tested on the truck, and then on the job with somebody close by.",
      },
    },
  ],
  places: UNITED_KINGDOM,
  proof: {
    keepFor: [silent(HSE_LIFT_TRUCKS)],
    keeps: [
      {
        fields: ["content", "personName", "testResult"],
        from: [source("Records"), source("Certificates of basic training")],
        kind: "says",
        words: {
          en: "Who was trained, in what, and how they did in the tests. It’s the safety agency’s guidance. No law asks for a certificate, and there’s no such thing as a lift-truck licence.",
        },
      },
    ],
  },
  subject: "forklifts",
  texts: [
    WORK_EQUIPMENT,
    HSE_LIFT_TRUCKS,
    WORK_EQUIPMENT_NORTHERN_IRELAND,
    HSENI_TRAINING,
    ...SAFETY_COST_TEXTS,
  ],
  who: {
    from: [...law("9(1)"), source("Introduction"), source("The law")],
    words: {
      en: "Every employer whose people drive a lift truck, even as a small part of the job. The law orders the training. What it holds is the safety agency’s guidance, written for England, Scotland and Wales.",
    },
  },
  work: ["forklifts"],
});
