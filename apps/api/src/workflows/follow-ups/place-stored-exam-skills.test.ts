import { checkCoverage } from "@zoonk/ai/tasks/curriculum/coverage-check";
import { translateExamWords } from "@zoonk/ai/tasks/research/translate-exam-words";
import { ensureGoalExamWords } from "@zoonk/core/library/exams/words/ensure-exam-words";
import { EGE_PHYSICS } from "@zoonk/core/seed/ege-physics-exam";
import { getPathSyllabusView } from "@zoonk/core/view-models/syllabus/get-syllabus-view";
import { and, countRows, prisma } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import {
  chapterSkillFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { assert, describe, expect, it, vi } from "vitest";
import { mockSession } from "../../../../../packages/core/src/_test-utils/mock-session";
import { taskResult } from "../_test-utils/recorded-outputs";
import { startOwedExamWords } from "../sweeps/exam-wording-sweep-workflow";
import { followUpsWorkflow } from "./follow-ups-workflow";

vi.mock("@zoonk/core/users/get-session", () => import("@/_test-utils/account-session"));

const EN: Record<string, string> = {
  Динамика: "Dynamics",
  ЕГЭ: "EGE",
  "Задача с развёрнутым ответом": "Extended-response problem",
  "Квантовая физика": "Quantum Physics",
  Кинематика: "Kinematics",
  "МКТ и термодинамика": "MKT and Thermodynamics",
  Механика: "Mechanics",
  "Молекулярная физика. Термодинамика": "Molecular Physics. Thermodynamics",
  "Основы МКТ": "Basics of molecular kinetic theory",
  Физика: "Physics",
  Фотоэффект: "Photoelectric effect",
  "Часть 1": "Part 1",
  "Часть 2": "Part 2: Extended-Response Problems",
  "Электрическое поле": "Electric field",
  Электродинамика: "Electrodynamics",
};

const citation = { passage: "", sourceId: "notice" };

const WRITTEN_MOCK = {
  adaptive: false,
  citations: [],
  order: null,
  scoring: {
    description: "",
    method: "raw",
    parts: [
      { citation, maxPoints: 23, minimum: null, name: "Часть 1", qualifying: false, questions: 20 },
      {
        citation,
        maxPoints: 22,
        minimum: null,
        name: "Часть 2",
        qualifying: false,
        questions: null,
      },
    ],
  },
  sections: [
    { day: null, kind: "objective", minutes: 120, name: "Часть 1", questions: 20 },
    {
      day: null,
      kind: "written",
      minutes: 115,
      name: "Часть 2",
      questions: null,
      tasks: [{ count: 6, description: "Задача с развёрнутым ответом", key: "long", points: 3 }],
    },
  ],
  timeLimitMinutes: 235,
  totalQuestions: 26,
};

async function existingLearner({ edges, written = false }: { edges: boolean; written?: boolean }) {
  const user = await userFixture();

  const exam = await examBlueprintFixture(
    written
      ? { ...EGE_PHYSICS, structure: { ...EGE_PHYSICS.structure, mock: WRITTEN_MOCK } }
      : EGE_PHYSICS,
  );

  const goal = await goalFixture({
    examBlueprintId: exam.id,
    kind: "exam",
    language: "en",
    userId: user.id,
  });

  const names = [
    ["Describe motion", "Механика"],
    ["Apply Newton's laws", "Механика"],
    ["Use momentum", "Механика"],
    ["Explain gas laws", "МКТ и термодинамика"],
    ["Use the first law", "МКТ и термодинамика"],
    ["Find field strength", "Электродинамика"],
    ["Analyse circuits", "Электродинамика"],
    ["Explain the photoelectric effect", "Квантовая физика"],
    ["Use vectors and trigonometry", "Mathematical Methods"],
    ["Work with graphs and units", "Mathematical Methods"],
    ["Estimate measurement uncertainty", "Experimental Methods"],
    ["Solve multi-step problems", "Extended-Response Problems"],
    ["Relate mass and particle count", "Molecular Physics and Thermodynamics"],
  ] as const;

  const skills = await Promise.all(names.map(([name]) => skillFixture({ name })));
  const byName = new Map(skills.map((skill) => [skill.name, skill]));
  const id = (name: string) => byName.get(name)!.id;

  if (edges) {
    await prisma.orm.public.SkillPrerequisite.createAndCount([
      { prerequisiteId: id("Use vectors and trigonometry"), skillId: id("Describe motion") },
      { prerequisiteId: id("Work with graphs and units"), skillId: id("Describe motion") },
    ]);
  }

  const plan = await planFixture({
    goalId: goal.id,
    graph: {
      skills: names.map(([name, area]) => ({
        area,
        lessons: 1,
        name,
        round: 0,
        skillId: id(name),
        ...(written && area === "Extended-Response Problems" ? { outcome: true } : {}),
      })),
    },
  });

  const [measurement, motion] = await Promise.all([
    libraryChapterFixture({ title: "Measurement and experimental evidence" }),
    libraryChapterFixture({ title: "Motion" }),
  ]);

  const item = (name: string, chapterId: string, position: number) =>
    planItemFixture({ chapterId, planId: plan.id, position, skillId: id(name) });

  await Promise.all([
    item("Work with graphs and units", measurement.id, 0),
    item("Estimate measurement uncertainty", measurement.id, 1),
    item("Use vectors and trigonometry", measurement.id, 2),
    item("Describe motion", motion.id, 3),
    item("Apply Newton's laws", motion.id, 4),
    chapterSkillFixture({ chapterId: measurement.id, skillId: id("Work with graphs and units") }),
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
  ]);

  mockSession(user.id);
  return { exam, goal, plan };
}

async function readPlan(goalId: string) {
  const result = await getPathSyllabusView({ goalId });
  const syllabus = result.status === "ready" ? result.syllabus : null;

  return {
    kind: syllabus?.kind,
    subjects: syllabus?.subjects.map((row) => ({
      areas: row.areas,
      chapters: row.chapters.map((chapter) => chapter.title),
      name: row.name,
      questions: row.questions,
      shortName: row.shortName,
      source: row.source,
      writtenTasks: syllabus.writtenPractice?.subjects?.find(
        ({ points }) => points.name === row.writtenPart,
      )?.tasks,
    })),
  };
}

describe("placing pre-existing exam plans after their first wording", () => {
  it("sweeps a leftover on a documents-language plan once and skips the clean plan", async () => {
    const exam = await examBlueprintFixture({
      language: "en",
      structure: {
        formats: [],
        mock: null,
        rules: [],
        subjects: [
          {
            citation: { passage: "", sourceId: "notice" },
            group: null,
            name: "Mechanics",
            questions: 5,
            topics: ["Motion"],
            weight: null,
          },
        ],
      },
    });

    const user = await userFixture();

    const skills = await Promise.all(
      ["Mechanics", "Experimental Methods"].map((area) => skillFixture({ name: area })),
    );

    const plans = await Promise.all(
      skills.map(async (skill) => {
        const goal = await goalFixture({
          examBlueprintId: exam.id,
          kind: "exam",
          language: "en",
          userId: user.id,
        });

        return planFixture({
          goalId: goal.id,
          graph: {
            skills: [
              { area: skill.name, lessons: 1, name: skill.name, round: 0, skillId: skill.id },
            ],
          },
        });
      }),
    );

    const [clean, dirty] = plans;
    assert(clean && dirty);

    const owed = () =>
      prisma.orm.public.FollowUp.where({ kind: "placeExamSkills", userId: user.id })
        .select("key", "revision")
        .all();

    vi.mocked(checkCoverage).mockImplementation(async ({ skills: unplaced }) =>
      taskResult({
        examWeights: [],
        missing: [],
        placements: unplaced.map((skill) => ({
          area: "Mechanics",
          key: skill.key,
          topics: ["Motion"],
        })),
      }),
    );

    await startOwedExamWords();
    await startOwedExamWords();

    await expect(owed()).resolves.toStrictEqual([{ key: dirty.id, revision: 0 }]);

    await followUpsWorkflow({ userId: user.id });
    await startOwedExamWords();

    await expect(owed()).resolves.toStrictEqual([]);

    await expect(
      prisma.orm.public.Plan.where({ id: dirty.id }).firstOrThrow(),
    ).resolves.toMatchObject({
      graph: { skills: [{ area: "Mechanics", name: "Experimental Methods" }] },
      // The Undo of the change before keeps the leftover group, so the repair retires it.
      version: dirty.version + 1,
    });

    await expect(
      prisma.orm.public.Plan.where({ id: clean.id }).firstOrThrow(),
    ).resolves.toMatchObject({ version: clean.version });

    expect(checkCoverage).toHaveBeenCalledOnce();
    expect(translateExamWords).not.toHaveBeenCalled();
  });

  it.each([
    { edges: true, written: false },
    { edges: false, written: false },
    { edges: true, written: true },
  ])("existing English learner, edges=$edges written=$written", async ({ edges, written }) => {
    const { exam, goal, plan } = await existingLearner({ edges, written });

    vi.mocked(translateExamWords).mockImplementation(async ({ lines }) =>
      taskResult({ words: Object.fromEntries(lines.map(({ text }) => [text, EN[text] ?? text])) }),
    );

    vi.mocked(checkCoverage).mockImplementation(async ({ skills }) =>
      taskResult({
        examWeights: [],
        missing: [],
        placements: skills
          .filter((skill) => skill.area === "Mathematical Methods")
          .map((skill) => ({ area: "Mechanics", key: skill.key, topics: ["Kinematics"] })),
      }),
    );

    await ensureGoalExamWords({ examBlueprintId: exam.id, language: "en" });

    await expect(
      countRows(
        prisma.orm.public.FollowUp.where({
          key: plan.id,
          kind: "placeExamSkills",
          userId: goal.userId,
        }),
      ),
    ).resolves.toBe(1);

    await followUpsWorkflow({ userId: goal.userId });

    await expect(
      countRows(
        prisma.orm.public.FollowUp.where({
          key: plan.id,
          kind: "placeExamSkills",
          userId: goal.userId,
        }),
      ),
    ).resolves.toBe(0);

    await expect(
      countRows(
        prisma.orm.public.PlanItem.where((row) =>
          and(
            row.planId.eq(plan.id),
            row.skill.some((skill) => skill.name.eq("Estimate measurement uncertainty")),
            row.status.eq("todo"),
          ),
        ),
      ),
    ).resolves.toBe(0);

    const after = await readPlan(goal.id);

    expect(checkCoverage).toHaveBeenCalledOnce();

    expect(
      vi
        .mocked(translateExamWords)
        .mock.calls.flatMap(([input]) => input.lines)
        .filter((line) => line.text === "Часть 2"),
    ).toStrictEqual(
      written ? [{ asks: ["Задача с развёрнутым ответом"], kind: "part", text: "Часть 2" }] : [],
    );

    expect(after.subjects?.map((row) => row.name)).toStrictEqual([
      "Mechanics",
      "Molecular Physics. Thermodynamics",
      "Electrodynamics",
      "Quantum Physics",
      ...(written ? ["Part 2: Extended-Response Problems"] : []),
    ]);

    const problems = after.subjects?.find(
      (row) => row.name === "Part 2: Extended-Response Problems",
    );

    expect(problems?.questions).toBe(written ? null : undefined);

    expect(problems?.writtenTasks?.map((task) => task.count)).toStrictEqual(
      written ? [6] : undefined,
    );

    expect(
      after.subjects
        ?.flatMap((section) => section.chapters)
        .filter((chapter) => chapter === "Measurement and experimental evidence"),
    ).toHaveLength(1);
  });
});
