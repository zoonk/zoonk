import { checkCoverage } from "@zoonk/ai/tasks/curriculum/coverage-check";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { skillFixture, skillPrerequisiteFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ENGLISH,
  LANGUAGES,
  MATH,
  SPANISH,
  choiceBlueprintFixture,
} from "../../exams/choices/_test-utils/choice-blueprint";
import { chooseExamOptionSkills } from "../../plans/_utils/exam-option-skills";
import { repairNoticePlan } from "../../plans/notice-plan-change";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { examStructureSchema } from "../exams/blueprint-contract";
import { mockDecision, mockSearchTerms, uniqueWord } from "../identity/_test-utils/identity-mocks";
import { addCoveredExamSkills } from "./_test-utils/covered-exam-skills";
import {
  loadExamGraphReconcile,
  prepareNoticeGraphRepair,
  saveReconciledExamGraph,
} from "./exam-graph-repair";

const provenance = {
  generatedAt: new Date().toISOString(),
  latencyMs: 0,
  model: "openai/gpt-6-sol",
  promptVersion: "coverage-test",
  provider: "test",
  requestedModel: "openai/gpt-6-sol",
  runId: "coverage-run",
  usage: {},
};

async function writtenGraph(country?: string) {
  const [blueprint, course] = await Promise.all([
    choiceBlueprintFixture(),
    courseFixture({ country: country ?? null, language: "pt" }),
  ]);

  if (country) {
    await db
      .update(tables.examBlueprints)
      .set({ country })
      .where(eq(tables.examBlueprints.id, blueprint.id));
  }

  const [reading, math, extra] = await Promise.all([
    skillFixture({ language: "pt", name: `Ler textos ${uniqueWord()}` }),
    skillFixture({ language: "pt", name: `Resolver problemas ${uniqueWord()}` }),
    skillFixture({ language: "pt", name: `Administrar o tempo de prova ${uniqueWord()}` }),
  ]);

  const strategy = {
    area: "Estratégia de prova",
    courseIds: [course.id],
    lessons: 3,
    name: extra.name,
    round: 0,
    skillId: extra.id,
    topics: [],
    weight: null,
  };

  const graph = {
    extraSkills: [strategy],
    skills: [
      { area: LANGUAGES, skill: reading, weight: 4 },
      { area: MATH, skill: math, weight: 5 },
    ].map(({ area, skill, weight }) => ({
      area,
      courseIds: [course.id],
      lessons: 3,
      name: skill.name,
      round: 0,
      skillId: skill.id,
      topics: [`Leitura: ${area}`],
      weight,
    })),
  };

  await db
    .insert(tables.examSkillGraphs)
    .values({
      examBlueprintId: blueprint.id,
      generatedAt: new Date(),
      graph,
      language: blueprint.language,
      model: "openai/gpt-6-sol",
      promptVersion: "graph-test",
      runId: "graph-run",
    });

  return { blueprint, graph, reading, strategy };
}

function mockMissingOptions({ readingId, word }: { readingId: string; word: string }) {
  const missing = [ENGLISH, SPANISH].map((area) => ({
    area,
    description: `Read short texts in ${area}`,
    estimatedLessons: 4,
    examWeight: 2,
    name: `Ler textos em ${area} ${word}`,
    prerequisites: [readingId],
    topics: [`Leitura: ${area}`],
  }));

  vi.mocked(checkCoverage).mockResolvedValue({
    data: { examWeights: [{ examWeight: 1, key: readingId }], missing, placements: [] },
    provenance,
  } as unknown as Awaited<ReturnType<typeof checkCoverage>>);
}

async function loadGraph(examBlueprintId: string) {
  const stored = foundRow(await db.query.examSkillGraphs.findFirst({ where: { examBlueprintId } }));
  return parsePlanGraph(stored.graph);
}

describe(saveReconciledExamGraph, () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockSearchTerms([uniqueWord()]);
    mockDecision(null);
  });

  it("adds missing exam options next to their prerequisites and removes the unrelated test-strategy extra", async () => {
    const { blueprint, graph, reading } = await writtenGraph();
    const word = uniqueWord();
    mockMissingOptions({ readingId: reading.id, word });

    await expect(
      addCoveredExamSkills({ examBlueprintId: blueprint.id, language: blueprint.language }),
    ).resolves.toStrictEqual([
      `Ler textos em ${ENGLISH} ${word}`,
      `Ler textos em ${SPANISH} ${word}`,
    ]);

    const repaired = await loadGraph(blueprint.id);
    const [stored, storedMath] = graph.skills;

    expect(repaired.skills.map((skill) => skill.area)).toStrictEqual([
      LANGUAGES,
      ENGLISH,
      SPANISH,
      MATH,
    ]);

    expect(repaired.skills[0]).toStrictEqual(stored);
    expect(repaired.skills[3]).toStrictEqual(storedMath);
    expect(repaired.extraSkills ?? []).toStrictEqual([]);

    const added = repaired.skills.slice(1, 3);

    expect(added).toMatchObject([
      { courseIds: stored?.courseIds, topics: [`Leitura: ${ENGLISH}`], weight: 2 },
      { courseIds: stored?.courseIds, topics: [`Leitura: ${SPANISH}`], weight: 2 },
    ]);

    await expect(
      db.query.skillPrerequisites.findMany({
        columns: { prerequisiteId: true, skillId: true },
        where: { skillId: { in: added.map((skill) => skill.skillId) } },
      }),
    ).resolves.toHaveLength(2);

    await expect(
      addCoveredExamSkills({ examBlueprintId: blueprint.id, language: blueprint.language }),
    ).resolves.toStrictEqual([]);

    expect(checkCoverage).toHaveBeenCalledOnce();
  });

  it("repairs a foreign exam with its country-specific course's skills", async () => {
    const { blueprint, reading } = await writtenGraph("PT");
    const word = uniqueWord();
    mockMissingOptions({ readingId: reading.id, word });

    const legacy = await skillFixture({
      language: "pt",
      name: `Ler textos em ${SPANISH} ${word}`,
      visibility: "public",
    });

    await addCoveredExamSkills({ examBlueprintId: blueprint.id, language: blueprint.language });
    const repaired = await loadGraph(blueprint.id);
    const added = repaired.skills.find((skill) => skill.area === SPANISH);

    const skill = foundRow(
      await db.query.skills.findFirst({ where: { id: foundRow(added).skillId } }),
    );

    expect(skill.country).toBe("PT");
    expect(skill.id).not.toBe(legacy.id);
  });

  it("brings a subject a wrong reading removed back to an existing plan after the corrected reading", async () => {
    const [{ blueprint, graph }, user] = await Promise.all([writtenGraph(), userFixture()]);
    const parsed = examStructureSchema.parse(blueprint.structure);

    const structure = {
      ...parsed,
      subjects: parsed.subjects.filter(({ name }) => name === LANGUAGES || name === MATH),
    };

    const goal = await goalFixture({
      examBlueprintId: blueprint.id,
      kind: "exam",
      language: blueprint.language,
      userId: user.id,
    });

    const plan = await planFixture({ goalId: goal.id, graph });

    const repair = async () => {
      await repairNoticePlan({ blueprintId: blueprint.id, goalId: goal.id, movesExamDays: false });
    };

    await db
      .update(tables.examBlueprints)
      .set({
        structure: {
          ...structure,
          subjects: structure.subjects.filter(({ name }) => name !== MATH),
        },
      })
      .where(eq(tables.examBlueprints.id, blueprint.id));

    await repair();

    const readPlan = async () => {
      const saved = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));
      return parsePlanGraph(saved.graph);
    };

    const areas = (saved: Awaited<ReturnType<typeof readPlan>>) =>
      saved.skills.map((skill) => skill.area);

    expect(areas(await loadGraph(blueprint.id))).toStrictEqual([LANGUAGES]);
    expect(areas(await readPlan())).toStrictEqual([LANGUAGES]);

    await db
      .update(tables.examBlueprints)
      .set({ structure })
      .where(eq(tables.examBlueprints.id, blueprint.id));

    await repair();

    vi.mocked(checkCoverage).mockResolvedValue({
      data: {
        examWeights: [],
        missing: [
          {
            area: MATH,
            description: "Solve the restored math questions",
            estimatedLessons: 6,
            examWeight: 5,
            name: `Resolver questões de matemática ${uniqueWord()}`,
            prerequisites: [],
            reference: "Notice",
            syllabusLine: `Leitura: ${MATH}`,
            topics: [`Leitura: ${MATH}`],
          },
        ],
        placements: [],
      },
      provenance,
      systemPrompt: "",
      usage: {
        inputTokenDetails: {
          cacheReadTokens: undefined,
          cacheWriteTokens: undefined,
          noCacheTokens: 0,
        },
        inputTokens: 0,
        outputTokenDetails: { reasoningTokens: undefined, textTokens: 0 },
        outputTokens: 0,
        totalTokens: 0,
      },
      userPrompt: "",
    });

    await expect(
      addCoveredExamSkills({ examBlueprintId: blueprint.id, language: blueprint.language }),
    ).resolves.toHaveLength(1);

    const shared = await loadGraph(blueprint.id);

    expect(areas(shared)).toStrictEqual([LANGUAGES, MATH]);
    expect(shared.skills.find((skill) => skill.area === MATH)?.lessons).toBe(6);

    await repair();

    expect(areas(await readPlan())).toStrictEqual([LANGUAGES, MATH]);

    const restored = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));
    await repair();

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ graph: restored.graph, version: restored.version });
  });

  it("brings back a restored subject's other skills when one of them stayed in the plan as a base", async () => {
    const [{ blueprint, graph }, user, other] = await Promise.all([
      writtenGraph(),
      userFixture(),
      skillFixture({ language: "pt", name: `Calcular porcentagens ${uniqueWord()}` }),
    ]);

    const [reading, math] = graph.skills;

    if (!reading || !math) {
      throw new Error("Expected both notice skills");
    }

    const percentages = { ...math, name: other.name, skillId: other.id, topics: ["Porcentagem"] };

    await db
      .update(tables.examSkillGraphs)
      .set({ graph: { ...graph, skills: [reading, math, percentages] } })
      .where(eq(tables.examSkillGraphs.examBlueprintId, blueprint.id));

    const goal = await goalFixture({
      examBlueprintId: blueprint.id,
      kind: "exam",
      language: blueprint.language,
      userId: user.id,
    });

    const plan = await planFixture({ goalId: goal.id, graph });

    const repair = async () => {
      await repairNoticePlan({ blueprintId: blueprint.id, goalId: goal.id, movesExamDays: false });
    };

    await repair();

    const restored = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

    expect(parsePlanGraph(restored.graph).skills.map((skill) => skill.skillId)).toStrictEqual([
      reading.skillId,
      math.skillId,
      other.id,
    ]);

    await repair();

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ graph: restored.graph, version: restored.version });
  });

  it("brings in no shared skills for a subject the plan teaches with its own", async () => {
    const [{ blueprint, graph }, user, own] = await Promise.all([
      writtenGraph(),
      userFixture(),
      skillFixture({ language: "pt", name: `Calcular ${uniqueWord()}` }),
    ]);

    const [reading, math] = graph.skills;

    if (!reading || !math) {
      throw new Error("Expected both notice skills");
    }

    const goal = await goalFixture({
      examBlueprintId: blueprint.id,
      kind: "exam",
      language: blueprint.language,
      userId: user.id,
    });

    const plan = await planFixture({
      goalId: goal.id,
      graph: {
        ...graph,
        skills: [reading, { ...math, area: "Cálculo", name: own.name, skillId: own.id }],
      },
    });

    await repairNoticePlan({ blueprintId: blueprint.id, goalId: goal.id, movesExamDays: false });

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ graph: plan.graph, version: plan.version });
  });

  it("keeps the winning shared graph when two reconciles read the same draft", async () => {
    const { blueprint, graph } = await writtenGraph();

    const snapshot = await loadExamGraphReconcile({
      examBlueprintId: blueprint.id,
      language: blueprint.language,
    });

    if (!snapshot) {
      throw new Error("Expected a draft to reconcile.");
    }

    const results = await Promise.all(
      [7, 13].map((lessons) =>
        saveReconciledExamGraph({
          examBlueprintId: blueprint.id,
          graph: { ...graph, skills: graph.skills.map((skill) => ({ ...skill, lessons })) },
          language: blueprint.language,
          storedGraph: snapshot.storedGraph,
          structure: snapshot.structure,
        }),
      ),
    );

    expect(results.filter(Boolean)).toHaveLength(1);

    const saved = await loadGraph(blueprint.id);

    expect(saved.skills.map((skill) => skill.lessons)).toStrictEqual(
      results[0] ? [7, 7] : [13, 13],
    );
  });

  it("teaches an option the notice only names to the learners who pick it", async () => {
    const { blueprint, graph } = await writtenGraph();
    const citation = { passage: "El sustentante presenta dos módulos", sourceId: "notice" };
    const structure = examStructureSchema.parse(blueprint.structure);
    const modules = ["Derecho", "Economía", "Psicología"];

    await db
      .update(tables.examBlueprints)
      .set({
        structure: {
          ...structure,
          choiceGroups: [{ name: "Módulos", take: 2 }],
          subjects: [
            ...structure.subjects,
            ...modules.map((name) => ({
              choiceGroup: "Módulos",
              citation,
              name,
              questions: null,
              topics: [],
              weight: null,
            })),
          ],
        },
      })
      .where(eq(tables.examBlueprints.id, blueprint.id));

    const key = { examBlueprintId: blueprint.id, language: blueprint.language };
    const snapshot = await loadExamGraphReconcile(key);

    if (!snapshot) {
      throw new Error("Expected a draft to reconcile.");
    }

    const [contracts, sources] = await Promise.all([
      skillFixture({ language: "pt", name: `Interpretar contratos ${uniqueWord()}` }),
      skillFixture({ language: "pt", name: `Identificar fontes do direito ${uniqueWord()}` }),
    ]);

    const [base] = graph.skills;

    if (!base) {
      throw new Error("The graph needs a skill.");
    }

    const law = [contracts, sources].map((skill) => ({
      ...base,
      area: "Derecho",
      name: skill.name,
      skillId: skill.id,
      topics: [],
    }));

    await expect(
      saveReconciledExamGraph({
        ...key,
        graph: { ...graph, skills: [...graph.skills, ...law] },
        storedGraph: snapshot.storedGraph,
        structure: snapshot.structure,
      }),
    ).resolves.toBe(true);

    const goal = { examBlueprintId: blueprint.id, kind: "exam" as const, language: "pt" };

    const studied = await Promise.all(
      [
        ["Derecho", "Economía"],
        ["Economía", "Psicología"],
      ].map(async (subjects) => {
        const chosen = await chooseExamOptionSkills({
          goal,
          graph: { skills: graph.skills },
          picks: { examChoices: [{ group: "Módulos", subjects }], examSubjects: [] },
        });

        return chosen.skills.map((skill) => skill.skillId);
      }),
    );

    expect(studied).toStrictEqual([
      [...graph.skills.map((skill) => skill.skillId), contracts.id, sources.id],
      graph.skills.map((skill) => skill.skillId),
    ]);
  });

  it("asks no model when the graph already teaches every topic", async () => {
    const blueprint = await choiceBlueprintFixture();

    await expect(
      addCoveredExamSkills({ examBlueprintId: blueprint.id, language: blueprint.language }),
    ).resolves.toStrictEqual([]);

    expect(checkCoverage).not.toHaveBeenCalled();
  });
});

describe(prepareNoticeGraphRepair, () => {
  it("keeps the extra when repairing the graph and prunes its out-of-notice prerequisite", async () => {
    const { blueprint, graph, strategy } = await writtenGraph();
    const outside = await skillFixture({ language: "pt", name: "Lógica do concurso anterior" });

    const [first] = graph.skills;

    if (!first) {
      throw new Error("Expected a notice skill");
    }

    await Promise.all([
      skillPrerequisiteFixture({ prerequisiteId: outside.id, skillId: strategy.skillId }),
      db
        .update(tables.examSkillGraphs)
        .set({
          graph: {
            ...graph,
            skills: [
              ...graph.skills,
              { ...first, area: "Lógica", name: outside.name, skillId: outside.id, topics: [] },
            ],
          },
        })
        .where(eq(tables.examSkillGraphs.examBlueprintId, blueprint.id)),
    ]);

    const notice = await prepareNoticeGraphRepair({
      examBlueprintId: blueprint.id,
      language: blueprint.language,
    });

    await expect(
      prepareNoticeGraphRepair({ examBlueprintId: blueprint.id, language: blueprint.language }),
    ).resolves.toStrictEqual(notice);

    const saved = foundRow(
      await db.query.examSkillGraphs.findFirst({ where: { examBlueprintId: blueprint.id } }),
    );

    expect(parsePlanGraph(saved.graph)).toStrictEqual(graph);
  });
});
