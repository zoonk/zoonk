import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { blueprintStructure } from "../../library/exams/_test-utils/exam-structure";
import { thirdsMath, thirdsQuestion } from "../../library/items/_test-utils/math-problems";
import { mockLearnerFixture, startFullMock } from "./_test-utils/mock-learner";
import { mockPaperKey } from "./_utils/mock-supply-request";
import { getMock } from "./get-mock";
import { listMockPrepWrites } from "./prepare-mock-questions";
import { startAnytimeMock } from "./start-anytime-mock";

const CITATION = { passage: "From the notice.", sourceId: "source" };
const PAPER = "Paper 1";
const FULL = { area: null, day: null, kind: "full" } as const;

const STRUCTURE = blueprintStructure({
  formats: [
    { citation: CITATION, description: "One correct", kind: "multipleChoice", options: null },
    {
      citation: CITATION,
      description: "One or more correct",
      kind: "multipleChoice",
      options: null,
      select: "all",
    },
    {
      citation: CITATION,
      description: "A non-negative integer",
      entry: { kind: "integer", places: null },
      kind: "numeric",
      options: null,
    },
  ],
  mock: {
    scoring: { description: "", method: "raw" },
    sections: [{ day: null, kind: "objective", minutes: 18, name: PAPER, questions: 9 }],
    timeLimitMinutes: 18,
    totalQuestions: 9,
  },
});

const NUMBER = {
  context: null,
  entry: { kind: "integer", places: null },
  math: thirdsMath,
  otherSolutions: [],
  question: thirdsQuestion,
};

type Bank = { numbers: number; onePicks: number; severalPicks: number };

async function formatsSetup(bank: Bank) {
  const [user, blueprint, skills] = await Promise.all([
    userFixture(),
    examBlueprintFixture({ structure: STRUCTURE }),
    Promise.all(
      ["Kinematics", "Probability"].map((name) =>
        skillFixture({ name: `${name} ${crypto.randomUUID()}` }),
      ),
    ),
  ]);

  const { goal } = await mockLearnerFixture({
    blueprintId: blueprint.id,
    skills: skills.map((skill) => ({ area: PAPER, skill })),
    userId: user.id,
  });

  const contents = [
    ...Array.from({ length: bank.onePicks }, () => ({
      content: choiceItemContent(),
      format: "multipleChoice" as const,
    })),
    ...Array.from({ length: bank.severalPicks }, () => ({
      content: { ...choiceItemContent(), select: "all" },
      format: "multipleChoice" as const,
    })),
    ...Array.from({ length: bank.numbers }, () => ({
      content: NUMBER,
      format: "numeric" as const,
    })),
  ];

  await Promise.all(
    skills.flatMap((skill) =>
      contents.map(({ content, format }) =>
        itemFixture({
          content,
          examBlueprintId: blueprint.id,
          format,
          heldFor: "mock",
          skillId: skill.id,
        }),
      ),
    ),
  );

  return { goal, skills };
}

function statedFormat(described: object) {
  return { citation: CITATION, description: "", kind: "multipleChoice", options: 5, ...described };
}

describe("a mock in the exam's own mix of formats", () => {
  it("asks each format its share of the paper, format by format", async () => {
    const { goal } = await formatsSetup({ numbers: 3, onePicks: 3, severalPicks: 3 });

    const result = await getMock(await startFullMock(goal.id));
    const questions = result.status === "ready" ? (result.mock.current?.questions ?? []) : [];

    expect(
      questions.map((question) =>
        question.format === "multipleChoice" ? `picks:${question.select ?? 1}` : question.format,
      ),
    ).toStrictEqual([
      ...Array.from({ length: 3 }, () => "picks:1"),
      ...Array.from({ length: 3 }, () => "picks:all"),
      ...Array.from({ length: 3 }, () => "numeric"),
    ]);
  });

  it("has the formats the bank is short of written first, numbers only for skills that take them", async () => {
    const { goal, skills } = await formatsSetup({ numbers: 0, onePicks: 2, severalPicks: 0 });
    const [kinematics, probability] = skills;

    await itemFixture({
      content: NUMBER,
      examBlueprintId: goal.examBlueprintId,
      format: "numeric",
      heldFor: "mock",
      skillId: kinematics?.id ?? "",
    });

    await expect(
      startAnytimeMock({ goalId: goal.id, input: { shape: FULL } }),
    ).resolves.toStrictEqual({ status: "preparing" });

    const request = await listMockPrepWrites({ goalId: goal.id });
    const writes = request.papers.flatMap((paper) => paper.writes);

    expect(
      writes.map(({ format, questionsPerSkill, skillIds }) => ({
        key: format.key,
        questionsPerSkill,
        skillIds,
      })),
    ).toStrictEqual([
      { key: "picks:all", questionsPerSkill: 2, skillIds: [kinematics?.id] },
      { key: "picks:all", questionsPerSkill: 1, skillIds: [probability?.id] },
      { key: "numeric:integer:", questionsPerSkill: 2, skillIds: [kinematics?.id] },
    ]);
  });

  it("writes nothing ahead for a free learner", async () => {
    const { goal } = await formatsSetup({ numbers: 0, onePicks: 1, severalPicks: 0 });

    const laterLearner = await userFixture();

    const later = await goalFixture({
      examBlueprintId: goal.examBlueprintId,
      kind: "exam",
      timezone: "UTC",
      userId: laterLearner.id,
    });

    await expect(listMockPrepWrites({ goalId: later.id })).resolves.toStrictEqual({
      papers: [],
      urgentShort: false,
    });
  });

  it("writes each section's formats for the skills of its subject, in their own style", async () => {
    const sections = ["Verbal Reasoning", "Quantitative Reasoning"];

    const [user, blueprint, words, ratios] = await Promise.all([
      userFixture(),
      examBlueprintFixture({
        structure: {
          formats: [
            statedFormat({
              description: "Compare two quantities",
              options: 4,
              sections: [sections[1]],
            }),
            statedFormat({ description: "One answer" }),
            statedFormat({ description: "Text Completion", sections: [sections[0]] }),
            statedFormat({
              description: "Two alike",
              options: 6,
              sections: [sections[0]],
              select: 2,
            }),
            statedFormat({
              description: "Type a number",
              entry: { kind: "fraction", places: null },
              kind: "numeric",
              options: null,
              sections: [sections[1]],
            }),
          ],
          mock: {
            ...STRUCTURE.mock,
            sections: sections.map((name) => ({
              day: null,
              kind: "objective",
              minutes: 8,
              name: `${name} (Section 1)`,
              questions: 4,
            })),
            timeLimitMinutes: 16,
            totalQuestions: 8,
          },
          rules: [],
          subjects: sections.map((name) => ({
            citation: CITATION,
            name,
            questions: 4,
            topics: [],
            weight: null,
          })),
        },
      }),
      skillFixture({ name: `Words ${crypto.randomUUID()}` }),
      skillFixture({ name: `Ratios ${crypto.randomUUID()}` }),
    ]);

    const { goal } = await mockLearnerFixture({
      blueprintId: blueprint.id,
      skills: [words, ratios].map((skill, index) => ({ area: sections[index] ?? null, skill })),
      userId: user.id,
    });

    const { papers } = await listMockPrepWrites({ goalId: goal.id, only: mockPaperKey(FULL) });
    const writes = papers.flatMap((paper) => paper.writes);

    expect(
      writes
        .map(({ format: written, skillIds }) => ({
          key: written.key,
          skillIds,
          style: written.style,
        }))
        .toSorted(
          (a, b) => a.key.localeCompare(b.key) || (a.style ?? "").localeCompare(b.style ?? ""),
        ),
    ).toStrictEqual([
      {
        key: "choice:4",
        skillIds: [ratios.id],
        style: "multipleChoice (4 options): Compare two quantities",
      },
      { key: "choice:5", skillIds: [ratios.id], style: "multipleChoice (5 options): One answer" },
      {
        key: "choice:5",
        skillIds: [words.id],
        style: "multipleChoice (5 options): One answer multipleChoice (5 options): Text Completion",
      },
      { key: "numeric:fraction:", skillIds: [ratios.id], style: "numeric: Type a number" },
      { key: "picks:2", skillIds: [words.id], style: "multipleChoice (6 options): Two alike" },
    ]);
  });
});
