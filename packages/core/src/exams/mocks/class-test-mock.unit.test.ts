import { describe, expect, it } from "vitest";
import { blueprintStructure } from "../../library/exams/_test-utils/exam-structure";
import { examStructureSchema } from "../../library/exams/blueprint-contract";
import { withClassTestMock } from "./class-test-mock";

const STRUCTURE = examStructureSchema.parse(blueprintStructure());

describe(withClassTestMock, () => {
  it("uses a ten-question, thirty-minute fallback for the learner's class test", () => {
    expect(withClassTestMock({ ownerId: "learner", structure: STRUCTURE }).mock).toMatchObject({
      timeLimitMinutes: 30,
      totalQuestions: 10,
    });
  });

  it("keeps a public exam's own conditions", () => {
    expect(withClassTestMock({ ownerId: null, structure: STRUCTURE }).mock).toBeNull();
  });
});
