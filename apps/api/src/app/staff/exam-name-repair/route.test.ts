import { STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { prisma } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { isJsonObject } from "@zoonk/utils/json";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { cliTokenFixture } from "../../../../../../packages/auth/src/_test-utils/cli-tokens";
import {
  EGE_ROW,
  EGE_WORDS,
} from "../../../../../../packages/core/src/library/exams/words/_test-utils/ege-exam";
import { staffRequest } from "../_test-utils/requests";
import { sendStaffAuthorization } from "../_test-utils/staff-authorization";
import { POST as repair } from "./route";

function call(body: object) {
  return repair(staffRequest({ body, path: "/staff/exam-name-repair" }));
}

async function signIn(canRepair: boolean) {
  const { accessToken } = await cliTokenFixture({
    scopes: canRepair ? [STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE] : [STAFF_READ_SCOPE],
    user: await userFixture({ role: "admin" }),
  });

  sendStaffAuthorization(`Bearer ${accessToken}`);
}

async function examGoal() {
  const [exam, active, option, learner] = await Promise.all([
    examBlueprintFixture(EGE_ROW),
    skillFixture(),
    skillFixture(),
    userFixture(),
  ]);

  const goal = await goalFixture({
    examBlueprintId: exam.id,
    kind: "exam",
    language: "en",
    userId: learner.id,
  });

  const graph = {
    optionSkills: [
      {
        area: "Геометрия",
        lessons: 2,
        name: option.name,
        phase: 0,
        skillId: option.id,
        subject: "Геометрия",
        topics: ["Векторы"],
      },
    ],
    skills: [
      {
        area: "Алгебра",
        lessons: 2,
        name: active.name,
        phase: 0,
        skillId: active.id,
        subject: "Алгебра",
        topics: ["Логарифмы"],
      },
    ],
  };

  const settings = {
    examChoices: [{ group: "Предмет по выбору", subjects: ["Алгебра"] }],
    examSubjects: ["Алгебра"],
    focusAreas: ["Алгебра"],
    reducedAreas: ["Геометрия"],
    skippedAreas: ["Геометрия"],
  };

  const [plan, writing] = await Promise.all([
    planFixture({ goalId: goal.id, graph, settings }),
    itemFixture({
      content: { writing: { criteria: [{ id: "criterion-1", name: "Алгебра", points: 2 }] } },
      examBlueprintId: exam.id,
      format: "essay",
      language: "en",
      skillId: active.id,
    }),
    learnerSkillFixture({
      recallDays: 3,
      reps: 4,
      skillId: active.id,
      state: "mastered",
      userId: learner.id,
    }),
    prisma.examResult.create({
      data: {
        examBlueprintId: exam.id,
        examName: "ЕГЭ, Профильная математика",
        goalId: goal.id,
        userId: learner.id,
      },
    }),
  ]);

  const done = await planItemFixture({
    completedAt: new Date("2026-11-29T12:00:00.000Z"),
    planId: plan.id,
    skillId: active.id,
    status: "done",
  });

  return { active, done, exam, goal, option, plan, writing };
}

describe("staff exam name repair", () => {
  beforeEach(() => {
    vi.mocked(start).mockClear();
  });

  it("previews the stored Russian names, applies the same report, and can run twice", async () => {
    const { active, done, exam, goal, option, plan, writing } = await examGoal();

    const [words, sibling] = await Promise.all([
      prisma.examBlueprintWords.create({
        data: {
          examBlueprintId: exam.id,
          language: "en",
          words: { ...EGE_WORDS, Algebra: "A different subject", EGE: "A different name" },
        },
      }),
      goalFixture({ examBlueprintId: exam.id, kind: "exam", language: "en", userId: goal.userId }),
    ]);

    const siblingPlan = await planFixture({
      goalId: sibling.id,
      settings: { examSubjects: ["Алгебра"] },
    });

    const body = { goalId: goal.id };

    await signIn(false);
    const previewResponse = await call(body);
    const preview: unknown = await previewResponse.json();

    const progress = {
      mastery: [{ lapses: 0, recallDays: 3, reps: 4, skillId: active.id, state: "mastered" }],
      planItems: [
        {
          completedAt: "2026-11-29T12:00:00.000Z",
          id: done.id,
          skillId: active.id,
          status: "done",
        },
      ],
    };

    expect(preview).toMatchObject({
      report: {
        after: {
          areas: {
            focus: ["Algebra"],
            reduced: ["Geometry"],
            setAside: [{ area: "Geometry", subject: "Geometry", topics: ["Vectors"] }],
            skipped: ["Geometry"],
            taken: [{ area: "Algebra", subject: "Algebra", topics: ["Logarithms"] }],
          },
          examName: "EGE, Advanced Mathematics",
          picks: {
            choices: [{ group: "Elective subject", subjects: ["Algebra"] }],
            subjects: ["Algebra"],
          },
          progress,
          skillIds: [active.id, option.id],
        },
        before: {
          areas: { taken: [{ area: "Алгебра" }] },
          examName: "ЕГЭ, Профильная математика",
          picks: {
            choices: [{ group: "Предмет по выбору", subjects: ["Алгебра"] }],
            subjects: ["Алгебра"],
          },
          progress,
          skillIds: [active.id, option.id],
        },
        missingWords: 0,
        status: "preview",
      },
    });

    await expect(call({ ...body, apply: true })).resolves.toMatchObject({ status: 403 });

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toStrictEqual(
      plan,
    );

    await expect(
      prisma.examBlueprintWords.findUniqueOrThrow({ where: { id: words.id } }),
    ).resolves.toStrictEqual(words);

    expect(start).not.toHaveBeenCalled();

    await signIn(true);
    const appliedResponse = await call({ ...body, apply: true });
    const applied: unknown = await appliedResponse.json();

    if (!isJsonObject(preview) || !isJsonObject(preview.report)) {
      throw new Error("The preview did not return its exam report.");
    }

    expect(applied).toStrictEqual({ ...preview, report: { ...preview.report, status: "applied" } });

    await expect(
      prisma.item.findUniqueOrThrow({ where: { id: writing.id } }),
    ).resolves.toMatchObject({
      content: { writing: { criteria: [{ id: "criterion-1", name: "Algebra", points: 2 }] } },
    });

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { id: siblingPlan.id } }),
    ).resolves.toMatchObject({ settings: { examSubjects: ["Алгебра"] } });

    const stored = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });
    const again = await call({ ...body, apply: true });

    await expect(again.json()).resolves.toMatchObject({
      report: { after: { examName: "EGE, Advanced Mathematics", progress }, status: "unchanged" },
    });

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toStrictEqual(
      stored,
    );

    const siblingRepair = await call({ after: goal.id, apply: true, examBlueprintId: exam.id });

    await expect(siblingRepair.json()).resolves.toMatchObject({
      next: null,
      report: {
        after: { picks: { subjects: ["Algebra"] } },
        goalId: sibling.id,
        status: "applied",
      },
    });

    await expect(
      prisma.item.findUniqueOrThrow({ where: { id: writing.id } }),
    ).resolves.toMatchObject({
      content: { writing: { criteria: [{ id: "criterion-1", name: "Algebra", points: 2 }] } },
    });

    expect(start).not.toHaveBeenCalled();
  });

  it("leaves an unworded exam intact in preview and starts one translation run on apply", async () => {
    const { exam, goal, plan } = await examGoal();

    await signIn(true);
    const preview = await call({ examBlueprintId: exam.id });

    await expect(preview.json()).resolves.toMatchObject({
      next: null,
      report: {
        goalId: goal.id,
        missingWords: Object.keys(EGE_WORDS).length,
        status: "needsWords",
      },
    });

    expect(start).not.toHaveBeenCalled();

    vi.mocked(start).mockResolvedValueOnce({ runId: "wording-run" } as Awaited<
      ReturnType<typeof start>
    >);

    const applied = await call({ apply: true, examBlueprintId: exam.id });

    expect(applied.status).toBe(202);
    await expect(applied.json()).resolves.toStrictEqual({ runId: "wording-run" });

    expect(start).toHaveBeenCalledExactlyOnceWith(
      expect.any(Function),
      [{ examBlueprintId: exam.id, language: "en" }],
      { hook: { token: `repair-exam-words:${exam.id}:en` } },
    );

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toStrictEqual(
      plan,
    );

    await expect(
      prisma.examBlueprintWords.count({ where: { examBlueprintId: exam.id } }),
    ).resolves.toBe(0);
  });
});
