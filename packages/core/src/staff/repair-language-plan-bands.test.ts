import { STAFF_READ_SCOPE } from "@zoonk/auth/cli-login-contract";
import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { cliTokenFixture } from "../../../auth/src/_test-utils/cli-tokens";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { createGoalPath } from "../plans/create-goal-plan";
import { repairLanguagePlanBands } from "./repair-language-plan-bands";

async function listShortPlans() {
  const short: string[] = [];
  let after: string | undefined;

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each page starts after the one before.
    const page = await repairLanguagePlanBands({ after, apply: false });

    if (page.status !== "ready") {
      throw new Error(`The repair refused the login: ${page.status}`);
    }

    short.push(...page.short.map((plan) => plan.planId));
    after = page.next ?? undefined;
  } while (after);

  return short;
}

async function languagePlan(levels: ("advanced" | "beginner" | "intermediate")[]) {
  const user = await userFixture();

  const library = await planLibraryFixture({
    skills: levels.map((level) => ({ area: "Italiano", lessons: 0, level, size: 2 })),
  });

  const { goal, plan } = await unplannedGoalFixture({
    details: { level: "none" },
    kind: "language",
    targetLanguage: "it",
    userId: user.id,
  });

  await createGoalPath({ goalId: goal.id, graph: library.graph });
  return plan.id;
}

describe(repairLanguagePlanBands, () => {
  it("lists only the language plans with no situations in a band an aim reaches", async () => {
    const admin = await userFixture({ role: "admin" });

    const { accessToken } = await cliTokenFixture({
      scopes: [STAFF_READ_SCOPE, "offline_access"],
      user: admin,
    });

    vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${accessToken}` }));

    const [short, whole] = await Promise.all([
      languagePlan(["beginner", "intermediate"]),
      languagePlan(["beginner", "intermediate", "advanced"]),
    ]);

    const listed = await listShortPlans();

    expect(listed).toContain(short);
    expect(listed).not.toContain(whole);

    const named = await repairLanguagePlanBands({
      apply: false,
      goalId: (await prisma.plan.findUniqueOrThrow({ where: { id: short } })).goalId,
    });

    expect(named).toMatchObject({ checked: 1, short: [{ missing: ["advanced"], planId: short }] });
  });
});
