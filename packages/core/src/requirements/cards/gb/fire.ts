import { type Requirement } from "../../requirement-contract";
import { NOT_READ, silent } from "../unsaid";
import {
  ENGLAND_AND_WALES,
  GREAT_BRITAIN,
  NORTHERN_IRELAND,
  SCOTLAND,
  UNITED_KINGDOM,
} from "./places";
import {
  FIRE_ACT_SCOTLAND,
  FIRE_NORTHERN_IRELAND,
  FIRE_ORDER,
  FIRE_ORDER_NORTHERN_IRELAND,
  FIRE_SCOTLAND,
  GOV_FIRE,
  GOV_SMALL_FIRE,
} from "./texts/fire";

const fireLaws = ({ england, others }: { england: string; others: string }) => [
  { article: `article ${england}`, text: FIRE_ORDER.id },
  { article: `regulation ${others}`, text: FIRE_SCOTLAND.id },
  { article: `regulation ${others}`, text: FIRE_NORTHERN_IRELAND.id },
];

const government = (article: string) => ({ article, text: GOV_FIRE.id });

const TRAINING = fireLaws({ england: "21", others: "20" });
const FIGHTING = fireLaws({ england: "13(3)(b)", others: "12(3)(b)" });
const PAID = fireLaws({ england: "21(2)(e)", others: "20(2)(e)" });
const INFORMATION = fireLaws({ england: "19(1)", others: "18(1)" });
const PROCEDURES = fireLaws({ england: "15(1)", others: "14(1)" });
const READ = [FIRE_ORDER, FIRE_SCOTLAND, FIRE_NORTHERN_IRELAND];
const small = (article: string) => ({ article, text: GOV_SMALL_FIRE.id });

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
      from: [government("Fire fighting equipment"), ...FIGHTING],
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
    {
      by: "company",
      from: PAID,
      id: "paid-time",
      todo: { en: "Give the training in working hours" },
      words: { en: "The training in working hours" },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "law",
  before: [
    {
      for: { places: ENGLAND_AND_WALES },
      from: [
        { article: "article 9(6)", text: FIRE_ORDER.id },
        { article: "article 19(1)", text: FIRE_ORDER.id },
      ],
      kind: "says",
      words: { en: "Your look at where a fire could hurt people, in writing" },
    },
    {
      for: { places: [SCOTLAND, NORTHERN_IRELAND] },
      from: [
        { article: "regulation 8", text: FIRE_SCOTLAND.id },
        { article: "regulation 8", text: FIRE_NORTHERN_IRELAND.id },
      ],
      kind: "says",
      words: {
        en: "Your look at where a fire could hurt people. It’s in writing with 5 employees or more, when the place needs a licence or registration, or when the fire service asks for it",
      },
    },
    NOT_READ,
  ],
  check: [],
  cost: [
    {
      for: { places: [NORTHERN_IRELAND] },
      from: [{ article: "41", text: FIRE_ORDER_NORTHERN_IRELAND.id }],
      kind: "says",
      words: {
        en: "When it puts somebody at risk of death or injury in a fire: a fine, up to 2 years in prison, or both",
      },
    },
    {
      for: { places: GREAT_BRITAIN },
      from: [
        { article: "article 32", text: FIRE_ORDER.id },
        { article: "72", text: FIRE_ACT_SCOTLAND.id },
      ],
      kind: "says",
      words: {
        en: "When it puts somebody at risk of death or serious injury in a fire: a fine, up to 2 years in prison, or both",
      },
    },
    NOT_READ,
  ],
  groups: [
    {
      again: [
        {
          for: { places: ENGLAND_AND_WALES },
          from: [...TRAINING, small("Staff training")],
          kind: "says",
          months: "companySets",
          words: {
            en: "From time to time, says the law. Typically every year in a small place, says the government’s guide for England.",
          },
        },
        {
          from: TRAINING,
          kind: "says",
          months: "companySets",
          words: { en: "From time to time, says the law, with no number." },
        },
      ],
      first: [{ countedFrom: "firstDay", from: TRAINING, kind: "says", limits: [{ days: 0 }] }],
      from: [...TRAINING, government("Fire drills and training")],
      holds: [silent(...READ)],
      id: "everybody",
      isEveryone: true,
      lasts: [silent(...READ)],
      starts: [
        {
          from: TRAINING,
          kind: "says",
          words: {
            en: "A new role, place, tool or way of working brings them new or bigger risks",
          },
        },
      ],
      who: { en: "Every employee" },
    },
    {
      again: [silent(...READ)],
      first: [silent(...READ)],
      from: [...PROCEDURES, ...FIGHTING],
      holds: [silent(...READ)],
      id: "fire-wardens",
      lasts: [silent(...READ)],
      starts: [silent(...READ)],
      who: { en: "The people you choose to lead others out, or to use an extinguisher" },
    },
  ],
  id: "gb-fire",
  languages: ["en"],
  lessons: [
    { covers: ["risks"], picture: "flame", title: { en: "How a fire starts at work" } },
    { covers: ["what-to-do"], picture: "stopwatch", title: { en: "The first minute" } },
    {
      covers: ["getting-out"],
      picture: "open door",
      title: { en: "Your way out, and where to meet" },
    },
    {
      covers: ["who-leads", "fire-plan"],
      picture: "helping hand",
      title: { en: "Who to follow, and who needs a hand" },
    },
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
    keepFor: [silent(...READ)],
    keeps: [
      {
        fields: [],
        for: { places: ENGLAND_AND_WALES },
        from: [government("Fire drills and training"), small("Records")],
        kind: "says",
        words: {
          en: "What came of each drill, and who was trained. It’s the government’s guidance.",
        },
      },
      silent(FIRE_SCOTLAND, FIRE_NORTHERN_IRELAND),
    ],
  },
  subject: "fire",
  texts: [...READ, GOV_FIRE, GOV_SMALL_FIRE, FIRE_ACT_SCOTLAND, FIRE_ORDER_NORTHERN_IRELAND],
  who: {
    alsoIn: [
      {
        places: [
          { country: "GB", region: "SCT" },
          { country: "GB", region: "NIR" },
        ],
        words: {
          en: "Scotland and Northern Ireland have their own rules, and ask for the same training. We haven’t read whom they leave out.",
        },
      },
    ],
    from: [
      { article: "article 6(1)(c)", text: FIRE_ORDER.id },
      ...TRAINING,
      government("Fire drills and training"),
    ],
    leavesOut: [
      {
        for: { places: ENGLAND_AND_WALES },
        from: [{ article: "article 6(1)(c)", text: FIRE_ORDER.id }],
        words: { en: "A ship, for its crew’s normal work on board" },
      },
    ],
    words: { en: "Every employer with a workplace in the United Kingdom." },
  },
};
