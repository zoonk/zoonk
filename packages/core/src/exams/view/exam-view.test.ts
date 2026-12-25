import { db, eq, tables } from "@zoonk/db";
import { learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { blueprintStructure } from "../../library/exams/_test-utils/exam-structure";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { EMPTY_BLUEPRINT_CONTENT } from "../../library/exams/empty-blueprint-content";
import { SESSION_NOW, sessionGoalFixture } from "../../sessions/_test-utils/session-goal";
import { getExamView } from "./get-exam-view";

const citation = { passage: "", sourceId: "notice" };

function paper(day: number) {
  return { day, kind: "objective" as const, minutes: 300, name: `Day ${day}`, questions: 45 };
}

function frequency(topic: string, level: "high" | "medium") {
  return { appearances: null, basis: "Past papers", citation, level, subject: "Math", topic };
}

async function examSetup({
  examDay,
  mock = null,
}: {
  examDay: string;
  mock?: ExamStructure["mock"];
}) {
  const user = await userFixture();

  const blueprint = await examBlueprintFixture({
    edition: {
      ...EMPTY_BLUEPRINT_CONTENT.edition,
      dates: [{ citation, date: examDay, kind: "exam", label: "Day 1", startTime: "13:30" }],
      questionCount: 90,
      timeZone: "America/Sao_Paulo",
      year: 2026,
    },
    name: "ENEM",
    structure: blueprintStructure({
      mock,
      subjects: [
        {
          citation,
          group: "Day 1",
          name: "Mathematics and its Technologies",
          questions: 45,
          topics: ["Functions", "Percentages"],
          weight: null,
        },
        {
          citation,
          group: "Day 2",
          name: "Humanities",
          questions: 45,
          topics: ["Brazil's Republic"],
          weight: null,
        },
      ],
    }),
    topicFrequency: [frequency("Percentages", "high"), frequency("Functions", "medium")],
  });

  const fixture = await sessionGoalFixture({
    goal: {
      examBlueprintId: blueprint.id,
      kind: "exam",
      targetDate: new Date(`${examDay}T00:00:00Z`),
    },
    userId: user.id,
  });

  const [percentages, functions, republic] = fixture.skills;

  await db
    .update(tables.plans)
    .set({
      graph: {
        skills: [
          {
            area: "Math",
            lessons: 1,
            name: "Percentages",
            round: 0,
            skillId: percentages?.id,
            weight: 2,
          },
          {
            area: "Math",
            lessons: 1,
            name: "Linear functions",
            round: 0,
            skillId: functions?.id,
            weight: 2,
          },
          {
            area: "Humanities",
            lessons: 1,
            name: "The Old Republic",
            round: 0,
            skillId: republic?.id,
            weight: 1,
          },
        ],
      },
    })
    .where(eq(tables.plans.id, fixture.plan.id));

  await learnerSkillFixture({ skillId: percentages?.id ?? "", state: "solid", userId: user.id });
  mockSession(user.id);

  return { ...fixture, blueprint, user };
}

describe("exam screen", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("maps the exam with topic frequency and the learner's level per subject", async () => {
    const { goal } = await examSetup({ examDay: "2026-11-08" });
    const result = await getExamView({ goalId: goal.id });

    expect(result).toMatchObject({
      exam: {
        days: [{ date: "2026-11-08", startTime: "13:30" }],
        examName: "ENEM",
        map: {
          hasFrequency: true,
          subjects: [
            {
              frequency: "high",
              group: "Day 1",
              level: { solid: 1, studied: 1, total: 2 },
              name: "Math",
              share: 0.5,
              topics: [
                { frequency: "high", name: "Percentages" },
                { frequency: "medium", name: "Functions" },
              ],
            },
            { frequency: null, group: "Day 2", level: { solid: 0, total: 1 }, name: "Humanities" },
          ],
          topicCount: 3,
        },
        mocks: [],
        stage: "preparing",
      },
      status: "ready",
    });
  });

  it("shows only the papers and subjects of the part of the exam the learner prepares", async () => {
    const { goal, plan } = await examSetup({
      examDay: "2026-11-08",
      mock: {
        adaptive: false,
        citations: [],
        order: null,
        scoring: { description: "", method: "raw" },
        sections: [paper(1), paper(2)],
        timeLimitMinutes: 600,
        totalQuestions: 90,
      },
    });

    await db
      .update(tables.plans)
      .set({ settings: { examSubjects: ["Mathematics"] } })
      .where(eq(tables.plans.id, plan.id));

    const result = await getExamView({ goalId: goal.id });
    const exam = result.status === "ready" ? result.exam : null;

    expect(exam?.format).toMatchObject([{ day: 1, minutes: 300, parts: [{ name: "Math" }] }]);

    expect(exam?.map?.subjects.map((subject) => subject.name)).toStrictEqual(["Math"]);
  });

  it("is only for exam goals", async () => {
    const user = await userFixture();
    const { goal } = await sessionGoalFixture({ userId: user.id });
    mockSession(user.id);

    await expect(getExamView({ goalId: goal.id })).resolves.toStrictEqual({ status: "notExam" });
  });
});
