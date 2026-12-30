import { describe, expect, it } from "vitest";
import { toOutlineSchema } from "./language-outline";

const COFFEE = { canDo: "Order a coffee", description: "At the counter.", title: "Order a coffee" };

const UNREAD_CHAPTER = {
  description: COFFEE.description,
  lessons: [{ ...COFFEE, estimatedMinutes: 3, skills: ["Order a drink"] }],
  objectives: [],
  reading: null,
  scene: COFFEE,
  skillKeys: [],
  title: COFFEE.title,
  tools: [],
};

function takesUnread(targetLanguage: string): boolean {
  return toOutlineSchema({ language: "en", level: "beginner", targetLanguage }).safeParse({
    chapters: [UNREAD_CHAPTER],
  }).success;
}

describe(toOutlineSchema, () => {
  it("takes no chapter without a reading lesson when the script has signs for every one", () => {
    expect({ ja: takesUnread("ja"), ru: takesUnread("ru"), zh: takesUnread("zh") }).toStrictEqual({
      ja: false,
      ru: true,
      zh: false,
    });
  });
});
