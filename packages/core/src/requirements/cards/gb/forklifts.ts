import { type LawWithoutCourse } from "../../requirement-contract";
import { GREAT_BRITAIN } from "./places";
import { HSE_LIFT_TRUCKS } from "./texts";

const source = (article: string) => ({ article, text: HSE_LIFT_TRUCKS.id });

const TEACHER = {
  en: "An instructor trained and experienced on that kind of truck, from your company or from outside",
};

export const gbForklifts: LawWithoutCourse = {
  asks: [
    {
      by: "person",
      from: [source("Basic training")],
      id: "basic",
      who: TEACHER,
      words: { en: "Driving the truck safely, learned away from the job, with a test at the end" },
    },
    {
      by: "person",
      from: [source("Specific job training")],
      id: "job",
      who: TEACHER,
      words: { en: "Your own trucks, loads, places and site rules" },
    },
    {
      by: "person",
      from: [source("Familiarisation training")],
      id: "supervised",
      who: { en: "Somebody who knows the work, close by" },
      words: { en: "The first days on the job, closely supervised" },
    },
    {
      by: "company",
      from: [source("Authorisation")],
      id: "authorization",
      todo: { en: "Write each driver’s authorization" },
      words: { en: "A written authorization for each kind of truck a person may drive" },
    },
    {
      by: "company",
      from: [source("Monitoring and assessment")],
      id: "watching",
      todo: { en: "Check how drivers do" },
      words: { en: "Checking how drivers do, at reasonable intervals" },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "law",
  before: [{ kind: "notRead" }],
  check: [],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [
        {
          from: [source("Refresher training")],
          kind: "says",
          months: "companySets",
          words: {
            en: "Before driving one alone. The company decides how often to repeat it: the safety agency gives 3 to 5 years as an example.",
          },
        },
      ],
      first: [
        {
          countedFrom: "newRole",
          from: [source("Authorisation")],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [source("Introduction; The law")],
      holds: [{ kind: "notRead" }],
      id: "forklift-driver",
      lasts: [{ kind: "silent", read: [HSE_LIFT_TRUCKS.id] }],
      reaches: [{ does: ["forklifts"] }],
      starts: [
        {
          from: [source("Refresher training")],
          kind: "says",
          words: { en: "After a long break, an accident, a near miss or unsafe driving" },
        },
        {
          from: [source("Refresher training; Conversion training")],
          kind: "says",
          words: { en: "When the work, the place or the kind of truck changes" },
        },
      ],
      who: { en: "Whoever drives one, even now and then" },
    },
  ],
  id: "gb-forklifts",
  languages: ["en"],
  name: { en: "Lift trucks" },
  needs: [],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [source("Basic training; Familiarisation training")],
      kind: "says",
      words: {
        en: "Driving, no. It’s learned and tested on the truck, and then on the job with somebody close by.",
      },
    },
  ],
  places: GREAT_BRITAIN,
  proof: {
    keepFor: [{ kind: "notRead" }],
    keeps: [
      {
        fields: ["content", "personName", "testResult"],
        from: [source("Records")],
        kind: "says",
        words: {
          en: "Who was trained, in what, and how they did in the tests. No law asks for a certificate, and there’s no such thing as a lift-truck license.",
        },
      },
    ],
  },
  subject: "forklifts",
  texts: [HSE_LIFT_TRUCKS],
  who: {
    from: [source("Introduction; The law")],
    words: {
      en: "Every employer in England, Wales and Scotland whose people drive a lift truck, even as a small part of the job.",
    },
  },
};
