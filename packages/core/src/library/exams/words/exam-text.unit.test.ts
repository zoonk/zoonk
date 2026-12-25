import { describe, expect, it } from "vitest";
import { blueprintStructure } from "../_test-utils/exam-structure";
import { type BlueprintContent } from "../blueprint-contract";
import { findSubjectPartNumbers } from "../subject-membership";
import { type ExamText, mapExamText } from "./exam-text";

const TYT = "Temel Yeterlilik Testi (TYT)";
const AYT = "Alan Yeterlilik Testleri (AYT)";

const ENGLISH = new Map([
  [TYT, "Basic Proficiency Test (TYT)"],
  [AYT, "Field Proficiency Tests (AYT)"],
  ["Fizik", "Physics"],
]);

const content: BlueprintContent = {
  edition: {
    check: null,
    citations: [],
    dates: [],
    noticeUrl: null,
    questionCount: null,
    sourceHash: "hash",
    timeZone: null,
    year: null,
  },
  structure: blueprintStructure({
    subjects: [
      {
        citation: { passage: "Fizik", sourceId: "guide" },
        group: TYT,
        name: "Fizik",
        otherGroups: [AYT],
        partNumbers: [
          {
            citation: { passage: "Fizik 7", sourceId: "guide" },
            maxPoints: null,
            part: TYT,
            questions: 7,
          },
          {
            citation: { passage: "Fizik 14", sourceId: "guide" },
            maxPoints: null,
            part: AYT,
            questions: 14,
          },
        ],
        questions: null,
        topics: [],
        weight: null,
      },
    ],
  }),
  topicFrequency: [],
};

describe(mapExamText, () => {
  it("a subject's numbers per part follow its parts into the learner's language", () => {
    const exam: ExamText = { ...content, name: "YKS", role: null };
    const worded = mapExamText(exam, (word) => ENGLISH.get(word.text) ?? null);
    const [physics] = worded.structure.subjects;

    expect(physics?.group).toBe("Basic Proficiency Test (TYT)");

    expect(
      findSubjectPartNumbers({ part: "Field Proficiency Tests (AYT)", subject: physics! })
        ?.questions,
    ).toBe(14);
  });
});
