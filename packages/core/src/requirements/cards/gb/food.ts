import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { UK_FOOD } from "./new-texts";
import { UNITED_KINGDOM } from "./places";

export const gbFood: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "chapter XII, point 1", text: UK_FOOD.id }],
      id: "hygiene",
      words: {
        en: "Food hygiene for each person’s job: clean hands, the right temperatures, raw apart from cooked, allergies",
      },
    },
    {
      by: "lesson",
      from: [{ article: "chapter XII, point 2", text: UK_FOOD.id }],
      id: "plan",
      words: { en: "The hygiene plan (HACCP), for whoever runs it" },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "silent", read: [UK_FOOD.id] }],
      first: [{ kind: "notRead" }],
      from: [{ article: "chapter XII", text: UK_FOOD.id }],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["food", "restaurantOrBar"] }],
      starts: [{ kind: "notRead" }],
      who: { en: "Whoever handles food" },
    },
  ],
  id: "gb-food",
  languages: ["en"],
  name: { en: "Food hygiene" },
  online: [{ kind: "notRead" }],
  places: UNITED_KINGDOM,
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "food",
  texts: [UK_FOOD],
  who: {
    from: [{ article: "chapter XII", text: UK_FOOD.id }],
    words: { en: "Every company that makes, serves or sells food, of any size." },
  },
});
