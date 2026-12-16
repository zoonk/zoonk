import { type UsageKind, prisma } from "@zoonk/db";
import { SEED_LANGUAGES, type SeedLanguage } from "@zoonk/db/prisma/seed/_utils/localize";
import { writeAnaPhasedExam } from "@zoonk/db/prisma/seed/learners/personas/ana-phased-exam";
import { buildPedroNarrowGoal } from "@zoonk/db/prisma/seed/learners/personas/pedro-narrow";
import { isJsonObject } from "@zoonk/utils/json";
import { getUsageRule } from "../entitlements/limits";
import { parsePlanGraph } from "../plans/path/plan-state";
import { toStoredGraph } from "../plans/path/stored-graph";
import { PROFILE_QUESTIONS } from "../profile/questions/profile-question-rules";
import { getAnsweredQuestions } from "../view-models/onboarding/onboarding-steps";

function isSeedLanguage(language: string): language is SeedLanguage {
  return SEED_LANGUAGES.some((seeded) => seeded === language);
}

/**
 * The named states a screen's scenario needs and no learner's day reaches by itself. Both
 * `createE2EPersona` and `pnpm dev:persona --state` apply them to private copies.
 * A state a learner's answer decides is reached by a scenario's steps, not written here.
 */
export const SCENARIO_STATES = [
  "reveal",
  "placement",
  "onboarding-level",
  "plan-building",
  "lesson-writing",
  "mock-ready",
  "mock-in-progress",
  "mock-answered",
  "call-result",
  "lessons-used-up",
  "maps-used-up",
  "foreign-exam",
  "narrow-goal",
  "notice-unconfirmed",
  "phased-exam",
] as const;

export type ScenarioState = (typeof SCENARIO_STATES)[number];

/** A free learner's whole allowance of `kind` counted now: the product's own limit, read here. */
async function spendAllowance({ kind, userId }: { kind: UsageKind; userId: string }) {
  const rule = getUsageRule({ kind, tier: "free" });
  const count = rule.day ?? rule.rolling30Days ?? 0;
  const now = new Date();

  await prisma.usageRecord.createMany({
    data: Array.from({ length: count }, () => ({
      countedAt: now,
      kind,
      targetId: crypto.randomUUID(),
      userId,
    })),
  });
}

/** Onboarding owes the level check again, and the plan's reveal after it; nothing comes before it. */
async function owePlacement(goalId: string) {
  const goal = await prisma.goal.findUniqueOrThrow({
    select: { details: true },
    where: { id: goalId },
  });

  const details = isJsonObject(goal.details) ? goal.details : {};

  const answered = [...new Set([...getAnsweredQuestions(details), ...PROFILE_QUESTIONS])].filter(
    (question) => question !== "placement",
  );

  await prisma.goal.update({
    data: { details: { ...details, answered }, planRevealedAt: null },
    where: { id: goalId },
  });
}

/**
 * Pedro's goal asked as one narrow question, its plan written with what each skill settles in it,
 * as the writer a narrow goal's plan owes would leave it.
 */
async function makeGoalNarrow(goalId: string) {
  const goal = await prisma.goal.findUniqueOrThrow({
    select: { details: true, language: true, plan: { select: { graph: true, id: true } } },
    where: { id: goalId },
  });

  if (!goal.plan || !isSeedLanguage(goal.language)) {
    throw new Error("--state narrow-goal needs a persona with a study plan. Try Pedro.");
  }

  const narrow = buildPedroNarrowGoal(goal.language);
  const graph = parsePlanGraph(goal.plan.graph);

  const skills = graph.skills.map((skill) => {
    const goalConnection = narrow.connections[skill.skillId];
    return goalConnection ? { ...skill, goalConnection } : skill;
  });

  if (!skills.some((skill) => skill.goalConnection)) {
    throw new Error("--state narrow-goal needs Pedro, whose plan teaches the stock market.");
  }

  const details = isJsonObject(goal.details) ? goal.details : {};

  await prisma.$transaction([
    prisma.goal.update({
      data: {
        details: { ...details, ...narrow.details },
        displayName: narrow.title,
        prompt: narrow.prompt,
        title: narrow.title,
      },
      where: { id: goalId },
    }),
    prisma.plan.update({
      data: { connectionsCheckedAt: new Date(), graph: toStoredGraph({ ...graph, skills }) },
      where: { id: goal.plan.id },
    }),
  ]);
}

/** The copy's newest finished call that met a goal, so its result has stars and what it earned. */
export async function findSeededCallResult(goalId: string): Promise<string> {
  const call = await prisma.languageConversation.findFirst({
    orderBy: { endedAt: "desc" },
    select: { id: true },
    where: { goalId, objectivesMet: { isEmpty: false }, status: "completed" },
  });

  if (!call) {
    throw new Error("--state call-result needs a persona with a finished call. Try Marcos.");
  }

  return call.id;
}

export async function writeScenarioState({
  goalId,
  state,
  userId,
}: {
  goalId: string;
  state:
    | "reveal"
    | "placement"
    | "lessons-used-up"
    | "maps-used-up"
    | "narrow-goal"
    | "notice-unconfirmed"
    | "phased-exam";
  userId: string;
}): Promise<void> {
  if (state === "reveal") {
    // Onboarding owes the plan's reveal until the learner presses its action.
    await prisma.goal.update({ data: { planRevealedAt: null }, where: { id: goalId } });
    return;
  }

  if (state === "placement") {
    await owePlacement(goalId);
    return;
  }

  if (state === "narrow-goal") {
    await makeGoalNarrow(goalId);
    return;
  }

  if (state === "phased-exam") {
    await writeAnaPhasedExam(prisma, { goalId, userId });
    return;
  }

  if (state === "notice-unconfirmed") {
    await prisma.goal.update({
      data: { researchUploadReason: "unverified" },
      where: { id: goalId },
    });

    return;
  }

  await spendAllowance({ kind: state === "lessons-used-up" ? "lessonStart" : "mindMap", userId });
}
