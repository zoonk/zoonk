import { describe, expect, it } from "vitest";
import { findOutsideNoticeSkills } from "./prune-notice-skills";

const subjects = [
  {
    name: "Public Finance",
    shortName: "Finance",
    topics: ["Budget laws"],
    writtenTasks: ["Fiscal opinion"],
  },
];

describe(findOutsideNoticeSkills, () => {
  it("keeps scored parts and matched content, walking prerequisites only from notice content", () => {
    const skills = [
      {
        area: "Public Finance",
        id: "budget",
        prerequisites: ["accounting"],
        topics: ["Budget laws"],
      },
      { area: "Accounting", id: "accounting", prerequisites: ["arithmetic"], topics: [] },
      { area: "Arithmetic", id: "arithmetic", topics: [] },
      { area: "Finance", id: "old" },
      { area: "Written exams", id: "writing", outcome: true, topics: [] },
      { area: "Fiscal opinion", id: "opinion", outcome: true, prerequisites: ["writing-base"] },
      { area: "Portuguese", id: "writing-base" },
      { area: "Finance", id: "reworded", topics: ["Laws on the budget"] },
      { area: "Public Finance", id: "scores", outcome: true, topics: [] },
      { area: "Public Finance", id: "irrelevant-finance", topics: [] },
      { area: "Strategy", id: "strategy", prerequisites: ["logic"], topics: [] },
      { area: "Logic", id: "logic" },
      { area: "English", id: "english", topics: ["Vocabulary"] },
      { area: "Portuguese", id: "portuguese", topics: [] },
      { area: "Constitutional Law", id: "law", topics: [] },
    ];

    expect(findOutsideNoticeSkills({ skills, subjects })).toStrictEqual([
      "writing-base",
      "irrelevant-finance",
      "strategy",
      "logic",
      "english",
      "portuguese",
      "law",
    ]);
  });

  it("keeps the whole graph when none of its skills has a notice topic", () => {
    const skills = [
      { area: "Finance", id: "old" },
      { area: "Strategy", id: "strategy", topics: [] },
      { area: "English", id: "english", topics: ["Vocabulary"] },
    ];

    expect(findOutsideNoticeSkills({ skills, subjects })).toStrictEqual([]);
  });

  it("drops known topic-less skills even when every area matches a subject", () => {
    const skills = [
      { area: "Finance", id: "budget", topics: ["Budget laws"] },
      ...Array.from({ length: 4 }, (_, index) => ({
        area: "Finance",
        id: String(index),
        topics: [],
      })),
    ];

    expect(findOutsideNoticeSkills({ skills, subjects })).toStrictEqual(["0", "1", "2", "3"]);
  });

  it("keeps a subject the notice scores without a syllabus, not one it only names", () => {
    const withPapers = [
      ...subjects,
      { name: "English", questions: 30, topics: [] },
      { name: "Dance history", questions: null, topics: [], weight: null },
    ];

    const skills = [
      { area: "Public Finance", id: "budget", topics: ["Budget laws"] },
      { area: "English", id: "reading", prerequisites: ["grammar"], topics: [] },
      { area: "English", id: "grammar", topics: [] },
      { area: "Dance history", id: "dance", topics: [] },
    ];

    expect(findOutsideNoticeSkills({ skills, subjects: withPapers })).toStrictEqual(["dance"]);
  });

  it("keeps an option the notice only names, prerequisites included", () => {
    const withModule = [...subjects, { choiceGroup: "Modules", name: "Law", topics: [] }];

    const skills = [
      { area: "Public Finance", id: "budget", topics: ["Budget laws"] },
      { area: "Law", id: "contracts", prerequisites: ["sources"], topics: [] },
      { area: "Law", id: "sources", topics: [] },
    ];

    expect(findOutsideNoticeSkills({ skills, subjects: withModule })).toStrictEqual([]);
  });
});
