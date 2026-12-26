import { type LawGroup, type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { inBoth } from "./in-both";
import { UNITED_KINGDOM } from "./places";
import { SAFETY_COST, SAFETY_COST_TEXTS } from "./safety-cost";
import {
  HANDLING,
  HANDLING_NORTHERN_IRELAND,
  HSE_CARE_HOMES,
  HSE_HANDLING,
  HSE_HANDLING_TRAINING,
} from "./texts/handling";
import { SAFETY_NORTHERN_IRELAND, SAFETY_REGULATIONS } from "./texts/safety";

const general = inBoth(SAFETY_REGULATIONS, SAFETY_NORTHERN_IRELAND);
const byHand = inBoth(HANDLING, HANDLING_NORTHERN_IRELAND);
const training = { article: "Training", text: HSE_HANDLING_TRAINING.id };
const careHomes = (article: string) => ({ article, text: HSE_CARE_HOMES.id });
const READ = [SAFETY_REGULATIONS, SAFETY_NORTHERN_IRELAND, HANDLING, HANDLING_NORTHERN_IRELAND];

const shared = {
  again: [
    {
      from: general("regulation 13(3)(a)"),
      kind: "says",
      months: "companySets",
      words: { en: "“Where appropriate”, says the law, with no number." },
    },
  ],
  first: [
    {
      countedFrom: "firstDay",
      from: general("regulation 13(2)(a)"),
      kind: "says",
      limits: [{ days: 0 }],
    },
  ],
  holds: [silent(...READ)],
  lasts: [silent(...READ)],
} satisfies Partial<LawGroup>;

const CHANGES = {
  from: general("regulation 13(2)(b)"),
  kind: "says" as const,
  words: { en: "A new role, place, tool or way of working brings them new or bigger risks" },
};

export const gbLifting: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [training],
      id: "risks",
      words: { en: "How people get hurt, and how to lift, push, pull and carry well" },
    },
    {
      by: "person",
      from: [training],
      id: "practice",
      who: { en: "Somebody who can see what they do wrong and put it right" },
      words: { en: "Practising it, with the trolleys and other aids they’ll use" },
    },
    {
      by: "person",
      for: { groups: ["moves-people"] },
      from: [careHomes("3.23")],
      id: "people",
      who: { en: "Somebody who knows how to move people, with your own equipment" },
      words: {
        en: "Moving a person the way their own plan says, with the hoist and sling you use",
      },
    },
    {
      by: "company",
      from: byHand("4(1)(b)"),
      id: "assessment",
      todo: { en: "Look at each lift that could hurt somebody" },
      words: {
        en: "A look at each lift you can’t avoid that could hurt somebody, and what makes it safer",
      },
    },
    {
      by: "company",
      for: { groups: ["moves-people"] },
      from: [careHomes("Key points to consider")],
      id: "plans",
      todo: { en: "Write how to move each person" },
      words: {
        en: "A plan for each person you move, looked at again when their needs change. It’s the safety agency’s guidance",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [
    {
      from: byHand("4(1)(b)"),
      kind: "says",
      words: { en: "Your look at each lift you can’t avoid that could hurt somebody" },
    },
  ],
  cost: SAFETY_COST,
  groups: [
    {
      ...shared,
      from: [...general("regulation 13"), training],
      id: "moves-things",
      reaches: [{ does: ["lifting"] }],
      starts: [CHANGES],
      who: { en: "Whoever lifts, pushes, pulls or carries what could hurt them" },
    },
    {
      ...shared,
      from: [...general("regulation 13"), careHomes("3.22"), careHomes("3.23")],
      id: "moves-people",
      reaches: [{ does: ["careForPeople"] }],
      starts: [
        CHANGES,
        {
          from: [careHomes("3.24")],
          kind: "says",
          words: { en: "A check shows that somebody isn’t doing it safely" },
        },
      ],
      who: { en: "Whoever helps people move: in and out of bed, a chair or a bath" },
    },
  ],
  id: "gb-lifting",
  languages: ["en"],
  name: { en: "Moving heavy things and people" },
  online: [
    {
      from: [training, careHomes("3.23")],
      kind: "says",
      words: {
        en: "In part. The safety agency wants practice too, with somebody watching, and on the hoist itself for whoever moves people.",
      },
    },
  ],
  places: UNITED_KINGDOM,
  proof: { keepFor: [silent(...READ)], keeps: [silent(...READ)] },
  subject: "lifting",
  texts: [...READ, HSE_HANDLING, HSE_HANDLING_TRAINING, HSE_CARE_HOMES, ...SAFETY_COST_TEXTS],
  who: {
    from: [
      ...general("regulation 13"),
      { article: "2(1)", text: HANDLING.id },
      { article: "Overview", text: HSE_HANDLING.id },
      careHomes("3.22"),
    ],
    words: {
      en: "Every company where somebody could get hurt by lifting, pushing, pulling or carrying things, or people. A light load can do it too. The order to train is in the general safety law, and what the training holds is the safety agency’s guidance.",
    },
  },
});
