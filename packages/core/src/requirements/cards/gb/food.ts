import { type LawGroup, type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import { inBoth } from "./in-both";
import { ENGLAND, NORTHERN_IRELAND, SCOTLAND, UNITED_KINGDOM } from "./places";
import {
  EU_FOOD,
  FOOD_ENGLAND,
  FOOD_NORTHERN_IRELAND,
  FOOD_SCOTLAND,
  FOOD_WALES,
  GOV_FOOD_STAFF,
  UK_FOOD,
} from "./texts/food-and-alcohol";

const hygiene = inBoth(UK_FOOD, EU_FOOD);
const STAFF = { article: "Staff training", text: GOV_FOOD_STAFF.id };
const PRISON = { en: "A fine, up to 2 years in prison, or both" };

const shared = {
  first: [silent(UK_FOOD, EU_FOOD)],
  holds: [silent(UK_FOOD, EU_FOOD)],
  lasts: [silent(UK_FOOD, EU_FOOD)],
  reaches: [{ does: ["food", "restaurantOrBar"] }],
  starts: [silent(UK_FOOD, EU_FOOD)],
} satisfies Partial<LawGroup>;

export const gbFood: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: hygiene("chapter XII, point 1"),
      id: "hygiene",
      words: {
        en: "Food hygiene for each person’s job: clean hands, the right temperatures, raw apart from cooked",
      },
    },
    {
      by: "lesson",
      from: [STAFF],
      id: "allergies",
      words: { en: "Allergies: what’s in each dish, and what to say when somebody asks" },
    },
    {
      by: "lesson",
      for: { groups: ["plan-keepers"] },
      from: hygiene("chapter XII, point 2"),
      id: "plan",
      words: { en: "How the hygiene plan (HACCP) works" },
    },
  ],
  asksMore: silent(UK_FOOD, EU_FOOD),
  before: [silent(UK_FOOD, EU_FOOD)],
  cost: [
    {
      for: { places: [ENGLAND] },
      from: [{ article: "19(2)", text: FOOD_ENGLAND.id }],
      kind: "says",
      words: PRISON,
    },
    {
      for: { places: [SCOTLAND] },
      from: [{ article: "17(2)", text: FOOD_SCOTLAND.id }],
      kind: "says",
      words: PRISON,
    },
    {
      for: { places: [NORTHERN_IRELAND] },
      from: [{ article: "17(2)", text: FOOD_NORTHERN_IRELAND.id }],
      kind: "says",
      words: PRISON,
    },
    { from: [{ article: "17(2)", text: FOOD_WALES.id }], kind: "says", words: PRISON },
  ],
  groups: [
    {
      ...shared,
      again: [
        {
          from: [STAFF],
          kind: "says",
          months: "companySets",
          words: {
            en: "The law gives no date. The government wants their training kept up to date.",
          },
        },
      ],
      from: hygiene("chapter XII, point 1"),
      id: "handlers",
      who: { en: "Whoever handles food" },
    },
    {
      ...shared,
      again: [silent(UK_FOOD, EU_FOOD)],
      from: hygiene("chapter XII, point 2"),
      id: "plan-keepers",
      who: { en: "Whoever writes your hygiene plan or keeps it going" },
    },
  ],
  id: "gb-food",
  languages: ["en"],
  name: { en: "Food hygiene" },
  online: [
    {
      from: [STAFF],
      kind: "says",
      words: {
        en: "Yes. The government accepts learning by yourself, on the job, or what somebody already did elsewhere.",
      },
    },
  ],
  places: UNITED_KINGDOM,
  proof: {
    keepFor: [silent(UK_FOOD, EU_FOOD)],
    keeps: [
      {
        fields: ["personName", "content"],
        from: [STAFF],
        kind: "says",
        words: {
          en: "A record of the training each person did, to show an inspector. No certificate is needed.",
        },
      },
    ],
  },
  subject: "food",
  texts: [
    UK_FOOD,
    EU_FOOD,
    GOV_FOOD_STAFF,
    FOOD_ENGLAND,
    FOOD_SCOTLAND,
    FOOD_WALES,
    FOOD_NORTHERN_IRELAND,
  ],
  who: {
    from: hygiene("chapter XII, point 1", "chapter XII, point 2"),
    words: {
      en: "Every company that makes, serves, stores or sells food, of any size. The law doesn’t ask for a course for whoever handles food: they can be supervised and shown how, or trained, as far as their job needs. Whoever runs the hygiene plan does have to be trained.",
    },
  },
});
