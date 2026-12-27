import { db } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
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

/** Each job starts on a subject of its own, which weighs more than the one both sit. */
async function examWithJobs() {
  const library = await planLibraryFixture({
    chapterPerSkill: true,
    skills: [
      { area: "Writing", lessons: 3, weight: 1 },
      { area: "Auditor", lessons: 3, weight: 5 },
      { area: "Analyst", lessons: 3, weight: 5 },
    ],
  });

  const blueprint = await examBlueprintFixture({
    language: "en",
    structure: blueprintStructure({
      subjects: [
        subject("Writing", { questions: 10 }),
        ...JOBS.map((job) => subject(job, { choiceGroup: "Job", questions: 60 })),
      ],
    }),
  });

  const [page] = await Promise.all([
    courseFixture({ examBlueprintId: blueprint.id, format: "exam", visibility: "public" }),
    examSkillGraphFixture({ blueprint, graph: library.graph }),
  ]);

  return { blueprint, graph: library.graph, page };
}

async function readFirstLesson({
  blueprint,
  choices,
  graph,
}: Pick<Awaited<ReturnType<typeof examWithJobs>>, "blueprint" | "graph"> & {
  choices: ExamChoice[];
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

  const first = await db.query.planItems.findFirst({
    orderBy: { position: "asc" },
    where: { planId: plan.id },
  });

  return first?.lessonId ?? null;
}

describe(listPageOpenings, () => {
  it("names the lesson each new learner's plan starts on, whichever option they pick", async () => {
    const { blueprint, graph, page } = await examWithJobs();
    const openings = await listPageOpenings(page);
    const lessonIds = openings.map(({ lessonId }) => lessonId);

    const starts = await Promise.all(
      [[], ...JOBS.map((job) => [{ group: "Job", subjects: [job] }])].map((choices) =>
        readFirstLesson({ blueprint, choices, graph }),
      ),
    );

    expect(starts).not.toContain(null);
    expect(new Set(starts).size).toBeGreaterThan(1);
    expect(lessonIds).toStrictEqual(expect.arrayContaining(starts));
    expect(lessonIds[0]).toBe(starts[0]);
  });
});

function examPage(examBlueprintId: string, isPublished: boolean) {
  return courseFixture({
    examBlueprintId,
    format: "exam",
    isPublished,
    language: "en",
    visibility: "public",
  });
}

describe(listExamsWithoutPage, () => {
  it("lists an exam people study for until its page is up, and never a private one", async () => {
    const user = await userFixture();

    const [paged, waiting, own] = await Promise.all([
      examBlueprintFixture(),
      examBlueprintFixture(),
      examBlueprintFixture({ ownerId: user.id, visibility: "private" }),
    ]);

    await Promise.all([
      ...[paged, waiting, own].map((blueprint) =>
        examSkillGraphFixture({ blueprint, graph: { skills: [] }, language: "en" }),
      ),
      examPage(paged.id, true),
      examPage(waiting.id, false),
    ]);

    const listed = await listExamsWithoutPage();
    const mine = new Set([paged.id, waiting.id, own.id]);

    expect(listed.filter(({ examBlueprintId }) => mine.has(examBlueprintId))).toStrictEqual([
      { examBlueprintId: waiting.id, language: "en" },
    ]);

    await expect(listExamsWithoutPage({ examBlueprintId: paged.id })).resolves.toStrictEqual([]);
  });
});
