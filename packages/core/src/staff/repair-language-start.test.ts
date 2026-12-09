import { randomUUID } from "node:crypto";
import {
  STAFF_PROPOSE_SCOPE,
  STAFF_READ_SCOPE,
  STAFF_REPAIR_SCOPE,
} from "@zoonk/auth/cli-login-contract";
import { prisma } from "@zoonk/db";
import { levelTestBankFixture } from "@zoonk/testing/fixtures/level-tests";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { cliTokenFixture } from "../../../auth/src/_test-utils/cli-tokens";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { createGoalPath } from "../plans/create-goal-plan";
import { repairLanguageStart } from "./repair-language-start";

async function signInCli({
  role = "admin",
  scopes = [STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE],
}: { role?: "admin" | "user"; scopes?: string[] } = {}) {
  const user = await userFixture({ role });
  const { accessToken } = await cliTokenFixture({ scopes, user });
  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${accessToken}` }));
}

function deferredTest() {
  const attemptId = randomUUID();

  const result = {
    attemptId,
    end: "audio_deferred",
    finishedAt: new Date().toISOString(),
    lessonsSkipped: 0,
    levelsSkipped: [],
    ranges: { reading: { high: "A2", low: "A1" } },
  };

  const answers = [
    { answerIndex: null, correct: null, durationMs: 1000, id: "reading-B1-0" },
    { answerIndex: null, correct: null, durationMs: 1000, id: "reading-A2-0" },
    { answerIndex: null, correct: null, durationMs: 1000, id: "reading-A1-0" },
    { answerIndex: 0, correct: true, durationMs: 1000, id: "reading-A1-1" },
    { answerIndex: null, audioDeferred: true, durationMs: 0, id: "listening-B1-0", skipped: true },
  ];

  return {
    attempt: { answers, attemptId, counted: 5, result, scores: { reading: 0 }, start: 2 },
    lastResult: result,
    usedConfirmations: [],
  };
}

async function languageGoal(details: Record<string, unknown>) {
  const [user, bank, library] = await Promise.all([
    userFixture(),
    levelTestBankFixture({ levels: CEFR_LEVELS }),
    planLibraryFixture({
      skills: [
        { lessons: 2, level: "beginner" },
        { lessons: 2, level: "intermediate" },
        { lessons: 2, level: "advanced" },
      ],
    }),
  ]);

  const { goal, plan } = await unplannedGoalFixture({
    ...bank.pair,
    dailyMinutes: 30,
    details,
    kind: "language",
    settings: { stopsAtAim: true },
    userId: user.id,
  });

  await createGoalPath({ goalId: goal.id, graph: library.graph });

  const [beginner, intermediate] = library.skills.map((skill) => skill.id);
  return { beginner, goal, intermediate, plan };
}

async function plannedSkills(planId: string): Promise<Set<string | null>> {
  const items = await prisma.planItem.findMany({ where: { kind: "lesson", planId } });
  return new Set(items.map((item) => item.skillId));
}

describe(repairLanguageStart, () => {
  it("places a plan from a test whose listening was put off, previewing with a read login and applying with the repair scope", async () => {
    const { beginner, goal, intermediate, plan } = await languageGoal({
      level: "intermediate",
      levelTest: deferredTest(),
      reason: "talk",
      targetScore: "B1",
    });

    const repair = (apply: boolean) => repairLanguageStart({ apply, goalId: goal.id });

    await expect(plannedSkills(plan.id)).resolves.not.toContain(beginner);

    await signInCli({ scopes: [STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE] });

    await expect(repair(false)).resolves.toStrictEqual({
      aim: "B1",
      placed: "A1",
      status: "preview",
    });

    await expect(repair(true)).resolves.toStrictEqual({ status: "missingScope" });

    await signInCli();

    await expect(repair(true)).resolves.toStrictEqual({
      aim: "B1",
      placed: "A1",
      status: "applied",
    });

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      details: { levelTest: { planningStart: 0 }, skillLevels: { reading: "A1" } },
    });

    const planned = await plannedSkills(plan.id);

    expect(planned).toContain(beginner);
    expect(planned).toContain(intermediate);

    await expect(repair(false)).resolves.toStrictEqual({
      aim: "B1",
      placed: null,
      status: "unchanged",
    });
  });

  it("keeps a reading level a newer test saved for the language", async () => {
    const { goal } = await languageGoal({
      level: "intermediate",
      levelTest: deferredTest(),
      reason: "talk",
      targetScore: "B1",
    });

    const row = {
      language: goal.targetLanguage ?? "",
      skill: "reading" as const,
      userId: goal.userId,
    };

    await prisma.languageSkillLevel.create({ data: { ...row, score: 2, startScore: 2 } });

    await signInCli();
    await repairLanguageStart({ apply: true, goalId: goal.id });

    await expect(prisma.languageSkillLevel.findFirstOrThrow({ where: row })).resolves.toMatchObject(
      { score: 2, startScore: 2 },
    );
  });

  it("lays out again a plan whose aim sat below the level the learner said", async () => {
    const { beginner, goal, intermediate, plan } = await languageGoal({
      level: "none",
      reason: "travel",
      targetScore: "A2",
    });

    await prisma.goal.update({
      data: { details: { level: "intermediate", reason: "travel", targetScore: "A2" } },
      where: { id: goal.id },
    });

    await signInCli();

    await expect(repairLanguageStart({ apply: false, goalId: goal.id })).resolves.toStrictEqual({
      aim: "B2",
      placed: null,
      status: "preview",
    });

    await expect(repairLanguageStart({ apply: true, goalId: goal.id })).resolves.toMatchObject({
      status: "applied",
    });

    const planned = await plannedSkills(plan.id);

    expect(planned).toContain(intermediate);
    expect(planned).not.toContain(beginner);
  });

  it("refuses a learner's login", async () => {
    const { goal } = await languageGoal({ level: "none", targetScore: "A2" });

    await signInCli({ role: "user" });

    await expect(repairLanguageStart({ apply: false, goalId: goal.id })).resolves.toStrictEqual({
      status: "forbidden",
    });
  });
});
