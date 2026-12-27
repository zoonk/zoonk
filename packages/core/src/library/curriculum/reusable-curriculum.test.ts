import { type CourseLevel, db, eq, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { passkeyFixture } from "../../../../auth/src/passkeys/_test-utils/passkey-authenticator";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import { mockAdminSession, mockSession } from "../../_test-utils/mock-session";
import { withApproval } from "../../_test-utils/staff-approval";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { MissingExamWordsError } from "../exams/words/exam-words";
import { type CurriculumScope } from "./curriculum-scope";
import { resetExamSkillGraphForAdmin } from "./exam-skill-graph-reset";
import { loadGoalCurriculumInputs } from "./goal-curriculum-inputs";
import {
  claimLanguageSkillGraph,
  findReusableCurriculum,
  saveExamSkillGraph,
} from "./reusable-curriculum";

const SHARED: CurriculumScope = {
  generalGoal: "Immunology board exam",
  language: "pt",
  ownerId: null,
  targetLanguage: null,
  teamId: null,
};

type GoalAttrs = { details?: Record<string, unknown>; language?: string };

async function newGoal({
  blueprintId,
  details = {},
  language = "pt",
  primaryCourseId,
  userId,
}: GoalAttrs & { blueprintId: string; primaryCourseId?: string; userId?: string }) {
  const user = userId ? { id: userId } : await userFixture();

  const goal = await goalFixture({
    details,
    examBlueprintId: blueprintId,
    kind: "exam",
    language,
    primaryCourseId,
    userId: user.id,
  });

  await planFixture({ goalId: goal.id });

  const inputs = await loadGoalCurriculumInputs(goal.id);

  if (!inputs) {
    throw new Error("The goal's curriculum inputs couldn't be read.");
  }

  return inputs;
}

async function builtGoal({
  blueprintId,
  details = {},
  format = "core",
  language = "pt",
  promptVersion = "v1",
  runId = crypto.randomUUID(),
  visibility = "public",
}: GoalAttrs & {
  blueprintId: string;
  format?: "core" | "exam";
  promptVersion?: string;
  runId?: string;
  visibility?: "private" | "public";
}) {
  const [inputs, course, skills] = await Promise.all([
    newGoal({ blueprintId, details, language }),
    courseFixture({ format, visibility }),
    Promise.all([skillFixture(), skillFixture()]),
  ]);

  await db
    .update(tables.goals)
    .set({ primaryCourseId: course.id })
    .where(eq(tables.goals.id, inputs.goal.id));

  const graph = {
    skills: plannedSkills(
      skills.map((skill) => ({
        ...skill,
        area: "Immunology",
        courseIds: [course.id],
        lessons: 3,
        weight: 3,
      })),
    ),
  };

  await saveExamSkillGraph({
    graph,
    inputs,
    provenance: generatedProvenance({ generatedAt: new Date(), promptVersion, runId }),
    scope: { ...SHARED, language },
  });

  return { course, graph, inputs, skills };
}

function idsOf(skills: readonly { id: string }[]) {
  return Object.fromEntries(skills.map((skill) => [skill.id, skill.id]));
}

describe(findReusableCurriculum, () => {
  it("plans every later learner from the exam's graph, whatever prompt version wrote it", async () => {
    const blueprint = await examBlueprintFixture({ language: "pt" });

    const built = await builtGoal({ blueprintId: blueprint.id, promptVersion: "older" });
    const inputs = await newGoal({ blueprintId: blueprint.id });

    const reused = await findReusableCurriculum({ inputs, scope: SHARED });

    expect(reused?.idsByKey).toStrictEqual(idsOf(built.skills));
    expect(reused?.courseIdsByKey).toStrictEqual({ [built.course.id]: built.course.id });
    expect(reused?.primaryCourseId).toBeNull();
    expect(reused?.provenance.promptVersion).toBe("older");

    expect(reused?.graph.skills.map((skill) => [skill.area, skill.phase])).toStrictEqual([
      ["Immunology", 1],
      ["Immunology", 1],
    ]);
  });

  it("keeps the exam's graph when every learner who had the exam is deleted", async () => {
    const blueprint = await examBlueprintFixture({ language: "pt" });
    const built = await builtGoal({ blueprintId: blueprint.id });

    await db.delete(tables.users).where(eq(tables.users.id, built.inputs.goal.userId));

    const inputs = await newGoal({ blueprintId: blueprint.id });

    await expect(findReusableCurriculum({ inputs, scope: SHARED })).resolves.toMatchObject({
      idsByKey: idsOf(built.skills),
    });
  });

  it("writes a new graph when the exam's doesn't fit the learner", async () => {
    const [blueprint, privateBlueprint] = await Promise.all([
      examBlueprintFixture({ language: "pt" }),
      examBlueprintFixture({ language: "pt" }),
    ]);

    await Promise.all([
      builtGoal({ blueprintId: privateBlueprint.id, visibility: "private" }),
      builtGoal({ blueprintId: blueprint.id }),
    ]);

    await db
      .insert(tables.examBlueprintWords)
      .values({
        examBlueprintId: blueprint.id,
        language: "en",
        words: { [blueprint.name]: "Immunology Exam" },
      });

    const [inPrivate, english] = await Promise.all([
      newGoal({ blueprintId: privateBlueprint.id }),
      newGoal({ blueprintId: blueprint.id, language: "en" }),
    ]);

    await expect(findReusableCurriculum({ inputs: inPrivate, scope: SHARED })).resolves.toBeNull();

    await expect(
      findReusableCurriculum({ inputs: english, scope: { ...SHARED, language: "en" } }),
    ).resolves.toBeNull();
  });

  it("keeps a graph for each language the exam's learners read, once the exam has words in it", async () => {
    const blueprint = await examBlueprintFixture({ language: "pt", name: "Prova de Imunologia" });
    const english = { ...SHARED, language: "en" };
    const portuguese = await builtGoal({ blueprintId: blueprint.id });

    await expect(builtGoal({ blueprintId: blueprint.id, language: "en" })).rejects.toThrow(
      MissingExamWordsError,
    );

    await db
      .insert(tables.examBlueprintWords)
      .values({
        examBlueprintId: blueprint.id,
        language: "en",
        words: { "Prova de Imunologia": "Immunology Exam" },
      });

    const built = await builtGoal({ blueprintId: blueprint.id, language: "en" });

    const [later, native, rows] = await Promise.all([
      newGoal({ blueprintId: blueprint.id, language: "en" }),
      newGoal({ blueprintId: blueprint.id }),
      db.query.examSkillGraphs.findMany({
        columns: { language: true },
        orderBy: { language: "asc" },
        where: { examBlueprintId: blueprint.id },
      }),
    ]);

    expect(rows).toStrictEqual([{ language: "en" }, { language: "pt" }]);
    expect(later.blueprintReference?.title).toBe("Immunology Exam");

    await expect(findReusableCurriculum({ inputs: later, scope: english })).resolves.toMatchObject({
      idsByKey: idsOf(built.skills),
    });

    await expect(findReusableCurriculum({ inputs: native, scope: SHARED })).resolves.toMatchObject({
      idsByKey: idsOf(portuguese.skills),
    });
  });

  it("never reuses a graph for a learner's private scope", async () => {
    const blueprint = await examBlueprintFixture({ language: "pt" });

    await builtGoal({ blueprintId: blueprint.id });

    const inputs = await newGoal({ blueprintId: blueprint.id });

    await expect(
      findReusableCurriculum({ inputs, scope: { ...SHARED, ownerId: inputs.goal.userId } }),
    ).resolves.toBeNull();

    await expect(findReusableCurriculum({ inputs, scope: SHARED })).resolves.not.toBeNull();
  });
});

describe(resetExamSkillGraphForAdmin, () => {
  it("lets an admin reset an exam's graph, so its next learner writes a new one", async () => {
    const [blueprint, admin, learner] = await Promise.all([
      examBlueprintFixture({ language: "pt" }),
      userFixture({ role: "admin" }),
      userFixture(),
    ]);

    await builtGoal({ blueprintId: blueprint.id });
    const inputs = await newGoal({ blueprintId: blueprint.id });

    mockSession(learner.id);

    await expect(
      resetExamSkillGraphForAdmin({ examBlueprintId: blueprint.id }),
    ).resolves.toStrictEqual({ status: "forbidden" });

    await expect(findReusableCurriculum({ inputs, scope: SHARED })).resolves.not.toBeNull();

    mockAdminSession(admin.id);
    const key = await passkeyFixture(admin.id);

    await expect(
      withApproval(key, (approval) =>
        resetExamSkillGraphForAdmin({ approval, examBlueprintId: blueprint.id }),
      ),
    ).resolves.toStrictEqual({ status: "reset" });

    await expect(findReusableCurriculum({ inputs, scope: SHARED })).resolves.toBeNull();
  });
});

describe("saving an exam's graph again", () => {
  it("replaces the stored graph for the run that wrote it, never for another run", async () => {
    const blueprint = await examBlueprintFixture({ language: "pt" });
    const runId = crypto.randomUUID();
    const built = await builtGoal({ blueprintId: blueprint.id, runId });

    const readSkillIds = async () => {
      const { graph } = foundRow(
        await db.query.examSkillGraphs.findFirst({ where: { examBlueprintId: blueprint.id } }),
      );

      return parsePlanGraph(graph).skills.map((skill) => skill.skillId);
    };

    const before = await readSkillIds();

    const provenance = generatedProvenance({ generatedAt: new Date(), runId });

    const save = (graph: typeof built.graph, run = provenance) =>
      saveExamSkillGraph({ graph, inputs: built.inputs, provenance: run, scope: SHARED });

    await save(
      { ...built.graph, skills: built.graph.skills.slice(0, 1) },
      { ...provenance, runId: crypto.randomUUID() },
    );

    await expect(readSkillIds()).resolves.toStrictEqual(before);

    const added = await skillFixture();

    await save({
      ...built.graph,
      skills: [...built.graph.skills, { ...built.graph.skills[0], skillId: added.id }],
    } as typeof built.graph);

    await expect(readSkillIds()).resolves.toStrictEqual([...before, added.id]);
  });
});

/** Tests share database rows, so each test's learners type words no other test's learners type. */
function italianPrompt(): string {
  return `Quero ficar fluente em italiano ${crypto.randomUUID().slice(0, 8)}`;
}

const BEFORE_TEST = { answered: ["reason", "level"], level: "basic" };

async function languageGoal({
  details = BEFORE_TEST,
  prompt,
  title = "Falar italiano com fluência",
}: {
  details?: Record<string, unknown>;
  prompt: string;
  title?: string;
}) {
  const user = await userFixture();

  const goal = await goalFixture({
    details,
    kind: "language",
    language: "pt",
    prompt,
    targetLanguage: "it",
    title,
    userId: user.id,
  });

  const inputs = await loadGoalCurriculumInputs(goal.id);

  if (!inputs) {
    throw new Error("The goal's curriculum inputs couldn't be read.");
  }

  return inputs;
}

function sharedScope(inputs: { goal: { title: string } }): CurriculumScope {
  return {
    generalGoal: inputs.goal.title,
    language: "pt",
    ownerId: null,
    targetLanguage: "it",
    teamId: null,
  };
}

const EVERY_BAND = ["beginner", "intermediate", "advanced"] as const;

async function claimedGraph(
  inputs: Awaited<ReturnType<typeof languageGoal>>,
  levels: readonly CourseLevel[] = EVERY_BAND,
) {
  const [course, skills] = await Promise.all([
    courseFixture({ language: "pt", targetLanguage: "it" }),
    Promise.all(levels.map((level) => skillFixture({ level }))),
  ]);

  await db
    .update(tables.goals)
    .set({ primaryCourseId: course.id })
    .where(eq(tables.goals.id, inputs.goal.id));

  const graph = {
    skills: plannedSkills(
      skills.map((skill) => ({ ...skill, area: "Italiano", courseIds: [course.id], lessons: 12 })),
    ),
  };

  const kept = await claimLanguageSkillGraph({
    graph,
    inputs,
    provenance: generatedProvenance({ generatedAt: new Date() }),
    scope: sharedScope(inputs),
  });

  return { course, kept, skills };
}

describe("a shared language goal's graph", () => {
  it("plans a later learner who typed the same words from it, whatever their goal's title, once their level test is done too", async () => {
    const prompt = italianPrompt();
    const first = await claimedGraph(await languageGoal({ prompt }));

    const later = await languageGoal({
      details: { answered: ["reason", "level"], level: "B1+", levelTest: { answers: [] } },
      prompt,
      title: "Ficar fluente em italiano",
    });

    const source = await courseFixture({ targetLanguage: "it", title: prompt });

    await expect(
      findReusableCurriculum({
        inputs: {
          ...later,
          sourceCourse: {
            country: null,
            format: source.format,
            id: source.id,
            ownerId: null,
            teamId: null,
            title: source.title,
          },
        },
        scope: { ...sharedScope(later), generalGoal: source.title },
      }),
    ).resolves.toBeNull();

    const reused = await findReusableCurriculum({ inputs: later, scope: sharedScope(later) });

    expect(first.kept).toBeNull();
    expect(reused?.idsByKey).toStrictEqual(idsOf(first.skills));
    expect(reused?.primaryCourseId).toBe(first.course.id);
  });

  it("builds a new graph for a goal typed in other words or with a course of its own", async () => {
    const prompt = italianPrompt();
    await claimedGraph(await languageGoal({ prompt }));

    const [other, owned] = await Promise.all([
      languageGoal({ prompt: italianPrompt() }),
      languageGoal({ prompt }),
    ]);

    await Promise.all([
      expect(
        findReusableCurriculum({ inputs: other, scope: sharedScope(other) }),
      ).resolves.toBeNull(),
      expect(
        findReusableCurriculum({
          inputs: owned,
          scope: { ...sharedScope(owned), ownerId: owned.goal.userId },
        }),
      ).resolves.toBeNull(),
    ]);
  });

  it("never plans from a graph missing a band, and keeps the next complete graph in its place", async () => {
    const prompt = italianPrompt();
    const stale = await claimedGraph(await languageGoal({ prompt }), ["beginner", "intermediate"]);
    const later = await languageGoal({ prompt });

    await expect(
      findReusableCurriculum({ inputs: later, scope: sharedScope(later) }),
    ).resolves.toBeNull();

    const complete = await claimedGraph(later);
    const next = await languageGoal({ prompt });
    const reused = await findReusableCurriculum({ inputs: next, scope: sharedScope(next) });

    expect(stale.kept).toBeNull();
    expect(complete.kept).toBeNull();
    expect(reused?.idsByKey).toStrictEqual(idsOf(complete.skills));
  });

  it("keeps a complete graph over a later one missing a band", async () => {
    const prompt = italianPrompt();
    const complete = await claimedGraph(await languageGoal({ prompt }));

    const stale = await claimedGraph(await languageGoal({ prompt }), ["beginner", "intermediate"]);

    expect(stale.kept?.idsByKey).toStrictEqual(idsOf(complete.skills));
  });

  it("gives the learner whose graph came second the graph kept first, when both answered the same at once", async () => {
    const prompt = italianPrompt();

    const [oneGoal, twoGoal] = await Promise.all([
      languageGoal({ prompt }),
      languageGoal({ prompt }),
    ]);

    const [one, two] = await Promise.all([claimedGraph(oneGoal), claimedGraph(twoGoal)]);
    const [first, later] = one.kept ? [two, one] : [one, two];

    expect(first.kept).toBeNull();
    expect(later.kept?.idsByKey).toStrictEqual(idsOf(first.skills));
  });
});
