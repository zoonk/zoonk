import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { listWrittenTasks } from "../../library/exams/written-tasks";
import { toProduceBlock } from "./produce-block";
import { startWriting } from "./start-writing";

const ESSAY = "Redação";

const STRUCTURE: ExamStructure = {
  formats: [],
  mock: {
    adaptive: false,
    citations: [],
    order: null,
    scoring: { description: "", method: "raw" },
    sections: [{ day: null, kind: "written", minutes: 90, name: ESSAY, questions: 1 }],
    timeLimitMinutes: 90,
    totalQuestions: 1,
  },
  rules: [],
  subjects: [],
};

describe("a written section the notice lists no tasks for, read in another language", () => {
  it("keeps the task key its official name gives, so a planned writing block still finds its task", async () => {
    const [blueprint, user] = await Promise.all([
      examBlueprintFixture({ language: "pt", name: "Vestibular", structure: STRUCTURE }),
      userFixture(),
    ]);

    await prisma.examBlueprintWords.create({
      data: {
        examBlueprintId: blueprint.id,
        language: "en",
        wordedAt: new Date(),
        words: { [ESSAY]: "Essay", Vestibular: "Vestibular" },
      },
    });

    const [official] = listWrittenTasks({ structure: STRUCTURE });

    if (!official) {
      throw new Error("The section is practiced as one task");
    }

    const goal = await goalFixture({
      examBlueprintId: blueprint.id,
      kind: "exam",
      language: "en",
      timezone: "UTC",
      userId: user.id,
    });

    const session = await studySessionFixture({
      goalId: goal.id,
      localDate: new Date("2026-11-20"),
      userId: user.id,
    });

    const block = await studySessionBlockFixture({
      ...toProduceBlock({ minutes: 90, taskKey: official.key, title: ESSAY, unit: "answer" }),
      sessionId: session.id,
    });

    mockSession(user.id);

    await expect(startWriting({ blockId: block.id })).resolves.toMatchObject({
      input: { taskKey: official.key },
      status: "needsPrompt",
    });
  });
});
