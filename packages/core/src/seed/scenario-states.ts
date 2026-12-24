import { type UsageKind, found, prisma } from "@zoonk/db";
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

  await prisma.orm.public.UsageRecord.createAndCount(
    Array.from({ length: count }, () => ({
      countedAt: now,
      kind,
      targetId: crypto.randomUUID(),
      userId,
    })),
  );
}

/** Onboarding owes the level check again, and the plan's reveal after it; nothing comes before it. */
async function owePlacement(goalId: string) {
  const goal = await prisma.orm.public.Goal.where({ id: goalId }).select("details").firstOrThrow();

  const details = isJsonObject(goal.details) ? goal.details : {};

  const answered = [...new Set([...getAnsweredQuestions(details), ...PROFILE_QUESTIONS])].filter(
    (question) => question !== "placement",
  );

  await found(
    prisma.orm.public.Goal.where({ id: goalId }).updateAll({
      details: { ...details, answered },
      planRevealedAt: null,
    }),
  );
}

/**
 * Pedro's goal asked as one narrow question, its plan written with what each skill settles in it,
 * as the writer a narrow goal's plan owes would leave it.
 */
async function makeGoalNarrow(goalId: string) {
  const goal = await prisma.orm.public.Goal.where({ id: goalId })
    .select("details", "language")
    .include("plan", (planRow) => planRow.select("graph", "id"))
    .firstOrThrow();

  const { plan } = goal;

  if (!plan || !isSeedLanguage(goal.language)) {
    throw new Error("--state narrow-goal needs a persona with a study plan. Try Pedro.");
  }

  const narrow = buildPedroNarrowGoal(goal.language);
  const graph = parsePlanGraph(plan.graph);

  const skills = graph.skills.map((skill) => {
    const goalConnection = narrow.connections[skill.skillId];
    return goalConnection ? { ...skill, goalConnection } : skill;
  });

  if (!skills.some((skill) => skill.goalConnection)) {
    throw new Error("--state narrow-goal needs Pedro, whose plan teaches the stock market.");
  }

  const details = isJsonObject(goal.details) ? goal.details : {};

  await prisma.transaction(async (tx) => {
    await found(
      tx.orm.public.Goal.where({ id: goalId }).updateAll({
        details: { ...details, ...narrow.details },
        displayName: narrow.title,
        prompt: narrow.prompt,
        title: narrow.title,
      }),
    );

    await found(
      tx.orm.public.Plan.where({ id: plan.id }).updateAll({
        connectionsCheckedAt: new Date(),
        graph: toStoredGraph({ ...graph, skills }),
      }),
    );
  });
}

/** The copy's newest finished call with a learner turn. */
export async function findSeededCallResult(goalId: string): Promise<string> {
  const call = await prisma.orm.public.LanguageConversation.where({
    goalId,
    spoke: true,
    status: "completed",
  })
    .orderBy((row) => row.endedAt.desc())
    .select("id")
    .first();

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
    await found(prisma.orm.public.Goal.where({ id: goalId }).updateAll({ planRevealedAt: null }));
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
    await found(
      prisma.orm.public.Goal.where({ id: goalId }).updateAll({
        researchUploadReason: "unverified",
      }),
    );

    return;
  }

  await spendAllowance({ kind: state === "lessons-used-up" ? "lessonStart" : "mindMap", userId });
}
