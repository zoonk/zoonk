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
  id: "gb-food",
  languages: ["en"],
  name: { en: "Food hygiene" },

  places: UNITED_KINGDOM,

  subject: "food",
  texts: [UK_FOOD],

  when: { words: { en: "The law gives no interval." } },
  who: {
    conditions: [{ work: ["foodService", "restaurantOrBar"] }],
    from: [{ article: "chapter XII", text: UK_FOOD.id }],
    people: { en: "Whoever handles food" },
    words: { en: "Every company that makes, serves or sells food, of any size." },
  },
});
