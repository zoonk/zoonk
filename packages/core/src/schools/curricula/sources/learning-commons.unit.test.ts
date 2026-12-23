import { describe, expect, it } from "vitest";
import { readLearningCommons } from "./learning-commons";

const SCHOOL = JSON.stringify(["K", "1", "2"]);

function toItemLine(identifier: string, description: string, type?: string) {
  const properties = {
    description,
    gradeLevel: SCHOOL,
    jurisdiction: "Oregon",
    normalizedStatementType: type,
  };

  return JSON.stringify({ identifier, labels: ["StandardsFrameworkItem"], properties });
}

function toChildLine(source: string, target: string) {
  return JSON.stringify({
    label: "hasChild",
    source_identifier: source,
    target_identifier: target,
  });
}

const FRAMEWORK = JSON.stringify({
  identifier: "framework",
  labels: ["StandardsFramework"],
  properties: {
    academicSubject: "Mathematics",
    attributionStatement: "Credit",
    author: "A state",
    dateModified: "2026-01-01",
    inLanguage: "en",
    isCurrent: "true",
    jurisdiction: "Oregon",
    license: "https://creativecommons.org/licenses/by/4.0/",
    name: "Mathematics",
  },
});

const LINES = {
  nodes: [
    FRAMEWORK,
    toItemLine("practice", "Model with mathematics.", "Standard"),
    toItemLine("grade", "Grade 1"),
    toItemLine("domain", "Algebraic reasoning"),
    toItemLine("add", "Add within 20.", "Standard"),
  ],
  relationships: [
    toChildLine("framework", "practice"),
    toChildLine("framework", "grade"),
    toChildLine("grade", "domain"),
    toChildLine("domain", "add"),
  ],
};

describe(readLearningCommons, () => {
  it("puts what's under a grade's heading in that grade, not the whole school's", async () => {
    const curricula = await Array.fromAsync(
      readLearningCommons({
        async *openLines(file) {
          yield* LINES[file];
        },
      }),
    );

    const [curriculum] = curricula;

    expect(curriculum?.items.map(({ grades, id }) => [id, grades])).toStrictEqual([
      ["practice", ["K", "1", "2"]],
      ["grade", ["1"]],
      ["domain", ["1"]],
      ["add", ["1"]],
    ]);
  });
});
