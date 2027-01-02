import { describe, expect, it } from "vitest";
import { readLearningCommons } from "./learning-commons";

const SCHOOL = ["K", "1", "2"];

function toItemLine({
  description,
  grades = SCHOOL,
  identifier,
  type,
}: {
  description: string;
  grades?: string[];
  identifier: string;
  type?: string;
}) {
  const properties = {
    description,
    gradeLevel: JSON.stringify(grades),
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
    attributionStatement:
      "Knowledge Graph is provided by Learning Commons. Oregon standards provided by A state available at https://example.org/math.pdf.",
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
    toItemLine({ description: "Model it.", identifier: "practice", type: "Standard" }),
    toItemLine({ description: "Grade 1", identifier: "grade" }),
    toItemLine({ description: "Algebraic reasoning", identifier: "domain" }),
    toItemLine({ description: "Add within 20.", identifier: "add", type: "Standard" }),
    toItemLine({ description: "Grade 2", grades: ["2"], identifier: "own" }),
    toItemLine({ description: "Tell time.", grades: ["1", "2"], identifier: "shared" }),
  ],
  relationships: [
    toChildLine("framework", "practice"),
    toChildLine("framework", "grade"),
    toChildLine("grade", "domain"),
    toChildLine("domain", "add"),
    toChildLine("framework", "own"),
    toChildLine("own", "shared"),
  ],
};

function readAll() {
  return Array.fromAsync(
    readLearningCommons({
      async *openLines(file) {
        yield* LINES[file];
      },
    }),
  );
}

/** Whether a row with these words, that its state calls a standard, is offered to teach. */
async function isOffered(description: string) {
  const curricula = await Array.fromAsync(
    readLearningCommons({
      async *openLines(file) {
        yield* file === "nodes"
          ? [
              ...LINES.nodes,
              toItemLine({ description, grades: ["1"], identifier: "held", type: "Standard" }),
            ]
          : [...LINES.relationships, toChildLine("framework", "held")];
      },
    }),
  );

  return curricula[0]?.items.find(({ id }) => id === "held")?.teachable;
}

describe(readLearningCommons, () => {
  it("reads the grade from a heading that carries the whole school's, and leaves shared statements be", async () => {
    const [curriculum] = await readAll();

    expect(curriculum?.items.map(({ grades, id }) => [id, grades])).toStrictEqual([
      ["practice", ["K", "1", "2"]],
      ["grade", ["1"]],
      ["domain", ["1"]],
      ["add", ["1"]],
      ["own", ["2"]],
      ["shared", ["1", "2"]],
    ]);
  });

  it("never offers what only holds a place in a state's list as a topic to teach", async () => {
    const held = [
      "Blank",
      "*Taxes* Intentionally Blank",
      "Begins in grades 9–12",
      "(Begins in grade 4.)",
      "Not applicable for literature.",
      "There is not a grade 3 standard for this concept. Please see preceding grades.",
    ];

    await expect(Promise.all(held.map((text) => isOffered(text)))).resolves.toStrictEqual(
      held.map(() => false),
    );

    await expect(
      isOffered("Not applicable to RL. Explain how claims in a text are supported by reasons."),
    ).resolves.toBe(true);
  });

  it("links to the page a person can read, and keeps the credit its license asks for", async () => {
    const [curriculum] = await readAll();

    expect(curriculum?.framework).toMatchObject({
      credit:
        "Knowledge Graph is provided by Learning Commons. Oregon standards provided by A state.",
      source: "https://example.org/math.pdf",
    });
  });
});
