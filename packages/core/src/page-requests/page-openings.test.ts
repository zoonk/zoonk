import { db } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { examSkillGraphFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { type ExamChoice } from "../exams/choices/exam-choices";
import { blueprintStructure, subject } from "../library/exams/_test-utils/exam-structure";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { createGoalPath } from "../plans/create-goal-plan";
import { listExamsWithoutPage } from "./exams-without-page";
import { listPageOpenings } from "./page-openings";

const JOBS = ["Auditor", "Analyst"] as const;

/** Each job has a subject of its own; `shared` adds one both sit, which weighs less than theirs. */
async function examWithJobs({ shared }: { shared: boolean }) {
  const areas = [...(shared ? ["Writing"] : []), ...JOBS];

  const library = await planLibraryFixture({
    chapterPerSkill: true,
    skills: areas.map((area) => ({ area, lessons: 3, weight: area === "Writing" ? 1 : 5 })),
  });

  const blueprint = await examBlueprintFixture({
    language: "en",
    structure: blueprintStructure({
      subjects: areas.map((area) =>
        area === "Writing"
          ? subject(area, { questions: 10 })
          : subject(area, { choiceGroup: "Job", questions: 60 }),
      ),
    }),
  });

  const [page] = await Promise.all([
    courseFixture({ examBlueprintId: blueprint.id, format: "exam", visibility: "public" }),
    examSkillGraphFixture({ blueprint, graph: library.graph }),
  ]);

  return { blueprint, graph: library.graph, page };
}

/** The lessons a new learner's own plan starts with. */
async function readFirstLessons({
  blueprint,
  choices = [],
  graph,
}: Pick<Awaited<ReturnType<typeof examWithJobs>>, "blueprint" | "graph"> & {
  choices?: ExamChoice[];
}) {
  const user = await userFixture();

  const { goal, plan } = await unplannedGoalFixture({
    examBlueprintId: blueprint.id,
    kind: "exam",
    language: "en",
    settings: { examChoices: choices },
    userId: user.id,
  });

  await createGoalPath({ goalId: goal.id, graph });

  const items = await db.query.planItems.findMany({
    orderBy: { position: "asc" },
    where: { kind: "lesson", planId: plan.id },
  });

  return items.map(({ lessonId }) => lessonId);
}

describe(listPageOpenings, () => {
  it("names the lessons a new learner's plan starts with", async () => {
    const exam = await examWithJobs({ shared: true });

    const openings = await listPageOpenings(exam.page);
    const lessons = await readFirstLessons(exam);

    expect(openings.length).toBeGreaterThan(1);

    expect(openings.map(({ lessonId }) => lessonId)).toStrictEqual(
      lessons.slice(0, openings.length),
    );
  });

  it("names each option's first lesson when the exam has nothing everyone sits", async () => {
    const exam = await examWithJobs({ shared: false });

    const starts = await Promise.all(
      JOBS.map(async (job) => {
        const choices = [{ group: "Job", subjects: [job] }];
        const [first] = await readFirstLessons({ ...exam, choices });
        return first;
      }),
    );

    const openings = await listPageOpenings(exam.page);

    expect(new Set(starts).size).toBe(JOBS.length);
    expect(openings.map(({ lessonId }) => lessonId)).toStrictEqual(starts);
  });
});

function examPage(examBlueprintId: string, attrs: Parameters<typeof courseFixture>[0]) {
  return courseFixture({
    examBlueprintId,
    format: "exam",
    imageUrl: "https://example.com/exam.webp",
    isPublished: true,
    language: "en",
    ...attrs,
    visibility: "public",
  });
}

describe(listExamsWithoutPage, () => {
  it("lists an exam people study for until its page is up with its art, and never a private one", async () => {
    const user = await userFixture();

    const [paged, artless, waiting, own] = await Promise.all([
      examBlueprintFixture(),
      examBlueprintFixture(),
      examBlueprintFixture(),
      examBlueprintFixture({ ownerId: user.id, visibility: "private" }),
    ]);

    await Promise.all([
      ...[paged, artless, waiting, own].map((blueprint) =>
        examSkillGraphFixture({ blueprint, graph: { skills: [] }, language: "en" }),
      ),
      examPage(paged.id, {}),
      examPage(artless.id, { imageUrl: null }),
      examPage(waiting.id, { isPublished: false }),
    ]);

    const listed = await listExamsWithoutPage();
    const mine = new Set([paged.id, artless.id, waiting.id, own.id]);

    expect(
      listed
        .map(({ examBlueprintId }) => examBlueprintId)
        .filter((id) => mine.has(id))
        .toSorted(),
    ).toStrictEqual([artless.id, waiting.id].toSorted());

    const goal = await goalFixture({ examBlueprintId: waiting.id, kind: "exam", userId: user.id });

    await expect(listExamsWithoutPage({ goalId: goal.id })).resolves.toStrictEqual([
      { examBlueprintId: waiting.id, language: "en" },
    ]);
  });
});
