import { randomUUID } from "node:crypto";
import { db, tables } from "@zoonk/db";
import { itemFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { mockSession } from "../../_test-utils/mock-session";
import { blueprintStructure } from "../../library/exams/_test-utils/exam-structure";
import { SESSION_NOW, sessionGoalFixture } from "../../sessions/_test-utils/session-goal";
import { getEssay } from "./get-essay";

describe("essay render reads", () => {
  it("reads a scheduled essay's prompt and drafts without writing", async () => {
    freezeClock(SESSION_NOW);
    const user = await userFixture();

    const blueprint = await examBlueprintFixture({
      name: "ENEM",
      structure: blueprintStructure({
        formats: [
          {
            citation: { passage: "", sourceId: "n" },
            description: "Essay",
            kind: "essay",
            options: null,
          },
        ],
      }),
    });

    const { goal, skills } = await sessionGoalFixture({
      goal: { examBlueprintId: blueprint.id, kind: "exam" },
      userId: user.id,
    });

    const item = await itemFixture({
      content: {
        context: "Theme: disinformation",
        keyPoints: ["Develop a supported argument"],
        question: "Write an essay",
        rubric: [
          { criterion: "Writing", description: "Clear writing" },
          { criterion: "Argument", description: "Support the argument" },
        ],
        sampleOutline: "Introduction and argument",
        writing: {
          aspects: [],
          assessedSkillIds: [skills[0]!.id],
          criteria: [{ id: "claim", name: "Claim", points: null }],
          grading: { criteria: [], language: null, rounding: null, zeroing: [] },
          keySource: "practiceKey",
          lines: 30,
          minimumWords: 30,
          points: 1000,
          taskKey: "redacao",
          title: "Disinformation",
        },
      },
      examBlueprintId: blueprint.id,
      format: "essay",
      skillId: skills[0]!.id,
    });

    const session = await studySessionFixture({ goalId: goal.id, userId: user.id });

    const admissionId = randomUUID();

    await db
      .insert(tables.writingAdmissions)
      .values({
        extra: false,
        id: admissionId,
        itemIds: [item.id],
        localDate: session.localDate,
        userId: user.id,
      });

    const block = await studySessionBlockFixture({
      kind: "produce",
      payload: { itemIds: [item.id], writing: { admissionId, draft: null, taskKey: "redacao" } },
      sessionId: session.id,
    });

    mockSession(user.id);
    const counts = await countDatabaseStatements(() => getEssay({ blockId: block.id }));

    expect(counts.writes).toBe(0);

    expect(counts.result).toMatchObject({ essay: { drafts: [] }, status: "ready" });
  });
});
