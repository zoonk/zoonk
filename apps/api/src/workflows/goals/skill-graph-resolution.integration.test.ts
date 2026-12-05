import { randomUUID } from "node:crypto";
import { EmptySkillGraphError } from "@zoonk/ai/tasks/curriculum/_utils/empty-skill-graph-error";
import {
  generateSkillGraphFrame,
  generateSkillGraphSection,
  generateWholeSkillGraph,
} from "@zoonk/ai/tasks/curriculum/skill-graph-calls";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { normalizeString } from "@zoonk/utils/string";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { taskResult } from "../_test-utils/recorded-outputs";
import { skillGraphTestWorkflow } from "../_test-utils/skill-graph-workflow";

vi.mock("@zoonk/ai/tasks/curriculum/skill-graph-calls", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateSkillGraphFrame: vi.fn(),
  generateSkillGraphSection: vi.fn(),
  generateWholeSkillGraph: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/identity/library-identity-decision", () => ({
  decideLibraryIdentity: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/identity/library-search-terms", () => ({ generateSearchTerms: vi.fn() }));

const SUBJECTS = ["Arithmetic", "Geometry", "Probability", "Statistics"];

const EXAM_STRUCTURE = {
  formats: ["multipleChoice" as const],
  subjects: SUBJECTS.map((name) => ({ name, topics: [`Apply ${name}`], weight: 0.25 })),
};

function skill(area: string, course: string) {
  return {
    area,
    course,
    description: `Apply ${area} to problems`,
    estimatedLessons: 4,
    examWeight: 1,
    key: area.toLowerCase(),
    level: "beginner" as const,
    name: `Apply ${area}`,
    outcome: false,
    phase: 1,
    prerequisites: [],
    topics: [],
  };
}

describe("skill graph retries and course resolution", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    vi.mocked(generateSearchTerms).mockImplementation(async ({ subjects }) =>
      taskResult({ subjects: subjects.map(() => ({ terms: [] })) }),
    );

    vi.mocked(decideLibraryIdentity).mockResolvedValue({ match: null, verdicts: [] });
  });

  it("retries a shared graph whose default-model call came back empty", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ kind: "learn", userId: user.id });
    const written = skill("Arithmetic", "math");

    const graph = {
      courses: [
        {
          countrySpecific: false,
          key: "math",
          levels: ["beginner" as const],
          title: "Mathematics",
        },
      ],
      estimatedHours: 0.4,
      phases: [{ estimatedHours: 0.4, milestone: "Solve problems", title: "Foundations" }],
      skills: [written],
    };

    // `generateWholeSkillGraph` throws this when the model's answer normalizes to nothing.
    vi.mocked(generateWholeSkillGraph)
      .mockRejectedValueOnce(new EmptySkillGraphError())
      .mockResolvedValue({ ...taskResult(graph), repaired: [] });

    const run = await start(skillGraphTestWorkflow, [goal.id]);

    await expect(run.returnValue).resolves.toMatchObject({ graph: { skills: [written] } });
    expect(generateWholeSkillGraph).toHaveBeenCalledTimes(2);
  });

  it("shows an exam's frame the courses other exams use, so a discipline titled as listed is the same course", async () => {
    const [user, blueprint, otherBlueprint, organization] = await Promise.all([
      userFixture(),
      examBlueprintFixture({ structure: EXAM_STRUCTURE }),
      examBlueprintFixture(),
      aiOrganizationFixture(),
    ]);

    const goal = await goalFixture({
      examBlueprintId: blueprint.id,
      kind: "exam",
      userId: user.id,
    });

    // Another exam's graph already placed a skill in the course this discipline goes by.
    const title = `Orçamento Público ${randomUUID().slice(0, 8)}`;

    const [listed, taught] = await Promise.all([
      courseFixture({
        normalizedTitle: normalizeString(title),
        organizationId: organization.id,
        title,
      }),
      skillFixture({ name: `Classificar receitas públicas ${title}` }),
    ]);

    await prisma.examSkillGraph.create({
      data: {
        examBlueprintId: otherBlueprint.id,
        generatedAt: new Date(),
        graph: {
          phases: [{ milestone: "Base", name: "Base" }],
          skills: [
            {
              area: title,
              courseIds: [listed.id],
              lessons: 4,
              name: taught.name,
              phase: 0,
              skillId: taught.id,
              topics: [],
              weight: 1,
            },
          ],
        },
        model: "test",
        promptVersion: "test",
        runId: randomUUID(),
      },
    });

    // The model titles its budget course as the list does.
    vi.mocked(generateSkillGraphFrame).mockImplementation(async (params) => {
      const copied = params.libraryCourses?.find((course) => course.title === title)?.title;

      const { data, ...result } = taskResult({
        courses: [
          {
            countrySpecific: false,
            key: "budget",
            levels: ["beginner" as const],
            title: copied ?? "Administração Financeira e Orçamentária",
          },
        ],
        phases: [{ milestone: "Solve problems", title: "Foundations" }],
        sections: SUBJECTS.map((area, index) => ({
          area,
          course: "budget",
          estimatedLessons: 4,
          phases: [1],
          skills: 1,
          subject: `S${index + 1}`,
        })),
      });

      return { ...result, output: data };
    });

    vi.mocked(generateSkillGraphSection).mockImplementation(async ({ part }) => {
      const section = part.sections[0]!;
      const { data, ...result } = taskResult({ skills: [skill(section.area, "budget")] });
      return { ...result, output: data };
    });

    const run = await start(skillGraphTestWorkflow, [goal.id, false, true]);
    const built = await run.returnValue;
    const [frameParams] = vi.mocked(generateSkillGraphFrame).mock.calls[0] ?? [];

    expect(frameParams?.libraryCourses).toContainEqual({ skills: [taught.name], title });
    expect(built.courseIdsByKey).toStrictEqual({ budget: listed.id });

    // An exact title skips the search terms and the identity decision.
    expect(generateSearchTerms).not.toHaveBeenCalled();
    expect(decideLibraryIdentity).not.toHaveBeenCalled();
  });

  it("saves an exam course under the id its Library lookup resolved, whatever the key's case", async () => {
    const [user, blueprint, organization] = await Promise.all([
      userFixture(),
      examBlueprintFixture({ structure: EXAM_STRUCTURE }),
      aiOrganizationFixture(),
    ]);

    const goal = await goalFixture({
      examBlueprintId: blueprint.id,
      kind: "exam",
      userId: user.id,
    });

    const word = `zq${randomUUID().replaceAll("-", "")}`;
    const title = `Matemática ${word}`;

    const existing = await courseFixture({
      normalizedTitle: normalizeString(title),
      organizationId: organization.id,
      title,
    });

    // The model wrote the course key in capitals; normalization lowercases it in the graph.
    const { data: frame, ...frameResult } = taskResult({
      courses: [
        {
          countrySpecific: false,
          key: "Math",
          levels: ["beginner" as const],
          title: `Mathematics ${word}`,
        },
      ],
      phases: [{ milestone: "Solve problems", title: "Foundations" }],
      sections: SUBJECTS.map((area, index) => ({
        area,
        course: "Math",
        estimatedLessons: 4,
        phases: [1],
        skills: 1,
        subject: `S${index + 1}`,
      })),
    });

    vi.mocked(generateSkillGraphFrame).mockResolvedValue({ ...frameResult, output: frame });

    vi.mocked(generateSkillGraphSection).mockImplementation(async ({ part }) => {
      const section = part.sections[0]!;
      const { data, ...result } = taskResult({ skills: [skill(section.area, "Math")] });
      return { ...result, output: data };
    });

    vi.mocked(generateSearchTerms).mockImplementation(async () =>
      taskResult({ subjects: [{ terms: [word] }] }),
    );

    // The identity call is a model call: the lookup's call matched the Library course, a second
    // call for the same course may not.
    vi.mocked(decideLibraryIdentity)
      .mockResolvedValueOnce({
        match: { id: existing.id, model: "test", probability: 0.99 },
        verdicts: [],
      })
      .mockResolvedValue({ match: null, verdicts: [] });

    const run = await start(skillGraphTestWorkflow, [goal.id, false, true]);
    const built = await run.returnValue;

    const created = await prisma.course.findMany({
      select: { id: true },
      where: { title: `Mathematics ${word}` },
    });

    expect({
      courseIdsByKey: built.courseIdsByKey,
      created,
      graphKeys: built.graph.courses.map((course) => course.key),
      searchCalls: vi.mocked(generateSearchTerms).mock.calls.length,
    }).toStrictEqual({
      courseIdsByKey: { math: existing.id },
      created: [],
      graphKeys: ["math"],
      searchCalls: 1,
    });
  });
});
