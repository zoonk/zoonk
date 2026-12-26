import { type Requirement } from "../../requirement-contract";
import { ENGLAND_AND_WALES, UNITED_KINGDOM } from "./places";
import {
  FIRE_NORTHERN_IRELAND,
  FIRE_ORDER,
  FIRE_SCOTLAND,
  GOV_FIRE,
  GOV_SMALL_FIRE,
} from "./texts";

const fireLaws = ({ england, others }: { england: string; others: string }) => [
  { article: `article ${england}`, text: FIRE_ORDER.id },
  { article: `regulation ${others}`, text: FIRE_SCOTLAND.id },
  { article: `regulation ${others}`, text: FIRE_NORTHERN_IRELAND.id },
];

const government = (article: string) => ({ article, text: GOV_FIRE.id });

const TRAINING = fireLaws({ england: "21", others: "20" });
const INFORMATION = fireLaws({ england: "19(1)", others: "18(1)" });
const PROCEDURES = fireLaws({ england: "15(1)", others: "14(1)" });

export const gbFire: Requirement = {
  asks: [
    {
      by: "lesson",
      from: INFORMATION,
      id: "risks",
      words: { en: "Where a fire could start at your work, and what stops it" },
    },
    {
      by: "lesson",
      from: TRAINING,
      id: "what-to-do",
      words: { en: "What to do to keep yourself and others safe" },
    },
    {
      by: "lesson",
      from: [...INFORMATION, ...PROCEDURES],
      id: "getting-out",
      words: { en: "The alarm, the way out and where to meet" },
    },
    {
      by: "lesson",
      from: INFORMATION,
      id: "who-leads",
      words: { en: "Who leads people out of the building" },
    },
    {
      by: "person",
      from: [...PROCEDURES, government("Fire drills and training")],
      id: "drill",
      who: { en: "The people you chose to lead everybody out" },
      words: { en: "A fire drill in the building" },
    },
    {
      by: "person",
      for: { places: ENGLAND_AND_WALES },
      from: [government("Fire fighting equipment")],
      id: "extinguishers",
      who: { en: "Somebody who knows the equipment in your building" },
      words: { en: "How to use the extinguishers, for whoever is expected to" },
    },
    {
      by: "company",
      from: PROCEDURES,
      id: "fire-plan",
      todo: { en: "Write a plan for a fire" },
      words: { en: "A plan for a fire, and enough trained people to get everybody out" },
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
          from: [...TRAINING, { article: "Staff training", text: GOV_SMALL_FIRE.id }],
          kind: "says",
          months: "companySets",
          words: {
            en: "When somebody starts, when their risks change, and again from time to time: typically every year, says England’s guide for small places. The government says to hold at least one drill a year, and that guide doesn’t find a full one essential in many small, simple places.",
          },
        },
      ],
      first: [{ countedFrom: "firstDay", from: TRAINING, kind: "says", limits: [{ days: 0 }] }],
      from: [
        ...TRAINING,
        { article: "article 3", text: FIRE_ORDER.id },
        government("Fire drills and training"),
      ],
      holds: [{ kind: "notRead" }],
      id: "everybody",
      isEveryone: true,
      lasts: [{ kind: "silent", read: [FIRE_ORDER.id] }],
      reaches: [],
      starts: [
        {
          from: TRAINING,
          kind: "says",
          words: { en: "Somebody moves to another place or gets a new role" },
        },
        {
          from: TRAINING,
          kind: "says",
          words: { en: "New equipment, technology or ways of working bring new risks" },
        },
      ],
      who: { en: "Every employee" },
    },
  ],
  id: "gb-fire",
  languages: ["en"],
  lessons: [
    { covers: ["risks"], title: { en: "How a fire starts at work" } },
    { covers: ["what-to-do"], title: { en: "The first minute" } },
    { covers: ["getting-out"], title: { en: "Your way out, and where to meet" } },
    { covers: ["who-leads", "fire-plan"], title: { en: "Who to follow, and who needs a hand" } },
  ],
  name: { en: "Fire safety" },
  needs: [
    {
      id: "emergencyPlan",
      words: { en: "Your plan for a fire: alarm, exits and meeting place, for each building" },
    },
    { id: "contacts", words: { en: "Who leads people out" } },
    { id: "risks", words: { en: "What your fire risk assessment found" } },
  ],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [...TRAINING, ...PROCEDURES],
      kind: "says",
      words: {
        en: "The lessons, yes, with your own building in them. The drill happens in the building.",
      },
    },
  ],
  places: UNITED_KINGDOM,
  proof: {
    keepFor: [{ kind: "silent", read: [FIRE_ORDER.id] }],
    keeps: [{ kind: "silent", read: [FIRE_ORDER.id] }],
  },
  subject: "fire",
  texts: [FIRE_ORDER, FIRE_SCOTLAND, FIRE_NORTHERN_IRELAND, GOV_FIRE, GOV_SMALL_FIRE],
  who: {
    from: [
      ...TRAINING,
      { article: "article 3", text: FIRE_ORDER.id },
      government("Fire drills and training"),
    ],
    words: {
      en: "Every employer with a workplace in the United Kingdom. Scotland and Northern Ireland have their own rules, and ask for the same training.",
    },
  },
};
