import { prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { itemFixture, skillsFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { examStructureSchema } from "../../library/exams/blueprint-contract";
import { CGU_WRITTEN_GRADING } from "./_test-utils/cgu-written";
import { type MockQuestionWrites, listMockPrepWrites } from "./prepare-mock-questions";

const NOW = new Date("2026-03-02T06:00:00Z");
const CITATION = { passage: "Synthetic notice", sourceId: "notice" };
const OBJECTIVE_SUBJECTS = ["Direito Administrativo", "Ética no Serviço Público"];

/** The written paper's name shares a word with the objective section's, as "Prova" and "Provas" do. */
const WRITTEN = "Prova discursiva";

function examStructure(writtenQuestions: number | null) {
  return examStructureSchema.parse({
    formats: [],
    mock: {
      adaptive: false,
      citations: [],
      order: null,
      scoring: { description: "Each right answer earns one point.", method: "raw" },
      sections: [
        {
          day: 1,
          kind: "objective",
          minutes: 60,
          name: "Provas objetivas",
          questions: 20,
          session: "Morning",
        },
        {
          day: 1,
          kind: "written",
          minutes: 60,
          name: WRITTEN,
          questions: null,
          session: "Afternoon",
          tasks: [
            {
              count: 1,
              description: "Short question",
              grading: CGU_WRITTEN_GRADING,
              key: "short",
              lines: 30,
              points: 100,
            },
          ],
        },
      ],
      timeLimitMinutes: 120,
      totalQuestions: null,
    },
    rules: [],
    subjects: [...OBJECTIVE_SUBJECTS, WRITTEN].map((name) => ({
      citation: CITATION,
      group: null,
      name,
      questions: name === WRITTEN ? writtenQuestions : 10,
      topics: [],
      weight: null,
    })),
  });
}

const AREAS = [...OBJECTIVE_SUBJECTS, ...OBJECTIVE_SUBJECTS, WRITTEN, WRITTEN];

async function paperSetup() {
  const [user, blueprint, skills] = await Promise.all([
    userFixture(),
    examBlueprintFixture({ structure: examStructure(2) }),
    skillsFixture(AREAS.map((area, index) => `${area} ${index} ${crypto.randomUUID()}`)),
  ]);

  const goal = await goalFixture({
    examBlueprintId: blueprint.id,
    kind: "exam",
    targetDate: new Date("2026-06-01T00:00:00Z"),
    userId: user.id,
  });

  await planFixture({
    goalId: goal.id,
    graph: {
      phases: [{ milestone: null, name: "Phase" }],
      skills: skills.map((skill, index) => ({
        area: AREAS[index],
        lessons: 1,
        name: skill.name,
        phase: 0,
        skillId: skill.id,
        weight: null,
      })),
    },
  });

  await prisma.subscription.create({
    data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
  });

  const written = new Set(
    skills.flatMap((skill, index) => (AREAS[index] === WRITTEN ? [skill.id] : [])),
  );

  return { blueprint, goal, written };
}

/** The written paper's skills already hold objective questions, as an earlier writer left them. */
async function bankWrittenSkillQuestions({
  examBlueprintId,
  written,
}: {
  examBlueprintId: string;
  written: ReadonlySet<string>;
}) {
  await Promise.all(
    [...written].flatMap((skillId) =>
      Array.from({ length: 10 }, () => itemFixture({ examBlueprintId, mockOnly: true, skillId })),
    ),
  );
}

/** Stands in for the question writers: every question each write asks for. */
async function writeQuestions({
  examBlueprintId,
  writes,
}: {
  examBlueprintId: string;
  writes: MockQuestionWrites["writes"];
}) {
  await Promise.all(
    writes.flatMap((write) =>
      write.skillIds.flatMap((skillId) =>
        Array.from({ length: write.questionsPerSkill }, () =>
          itemFixture({ examBlueprintId, mockOnly: true, skillId }),
        ),
      ),
    ),
  );
}

/** One pass of the daily supply: each paper in turn writes what it still lacks after the last. */
async function supplyPass({
  examBlueprintId,
  goalId,
}: {
  examBlueprintId: string;
  goalId: string;
}) {
  const { papers } = await listMockPrepWrites({ goalId });

  /* oxlint-disable no-await-in-loop -- Each paper draws on the questions the previous one wrote. */
  for (const { key } of papers) {
    const { papers: short } = await listMockPrepWrites({ goalId, only: key });
    await writeQuestions({ examBlueprintId, writes: short[0]?.writes ?? [] });
  }
  /* oxlint-enable no-await-in-loop */

  return papers;
}

async function writtenBankSetup() {
  const fixture = await paperSetup();

  await bankWrittenSkillQuestions({
    examBlueprintId: fixture.blueprint.id,
    written: fixture.written,
  });

  return fixture;
}

describe("writing an exam's mock questions ahead", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => vi.useRealTimers());

  it("asks no paper's questions of the written paper's skills", async () => {
    const { goal, written } = await writtenBankSetup();
    const { papers } = await listMockPrepWrites({ goalId: goal.id });

    const asked = papers.flatMap((paper) => paper.writes.flatMap((write) => write.skillIds));

    expect(papers.map(({ key }) => key)).toContain(JSON.stringify(["objective", 1, null]));
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.filter((skillId) => written.has(skillId))).toStrictEqual([]);
  });

  it("writes nothing on the next pass once every paper holds its questions", async () => {
    const { blueprint, goal } = await writtenBankSetup();

    const first = await supplyPass({ examBlueprintId: blueprint.id, goalId: goal.id });
    const { papers } = await listMockPrepWrites({ goalId: goal.id });

    expect(first.map(({ key }) => key)).toContain(JSON.stringify(["objective", 1, null]));
    expect(papers.flatMap((paper) => paper.writes)).toStrictEqual([]);
  });
});
