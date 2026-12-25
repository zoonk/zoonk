import { type UsageKind, db, eq, foundRow, tables } from "@zoonk/db";
import { SEED_LANGUAGES, type SeedLanguage } from "@zoonk/db/seed/_utils/localize";
import { writeAnaPhasedExam } from "@zoonk/db/seed/learners/personas/ana-phased-exam";
import { buildPedroNarrowGoal } from "@zoonk/db/seed/learners/personas/pedro-narrow";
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

  await db
    .insert(tables.usageRecords)
    .values(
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
  const goal = foundRow(
    await db.query.goals.findFirst({ columns: { details: true }, where: { id: goalId } }),
  );

  const details = isJsonObject(goal.details) ? goal.details : {};

  const answered = [...new Set([...getAnsweredQuestions(details), ...PROFILE_QUESTIONS])].filter(
    (question) => question !== "placement",
  );

  await db
    .update(tables.goals)
    .set({ details: { ...details, answered }, planRevealedAt: null })
    .where(eq(tables.goals.id, goalId))
    .returning({ id: tables.goals.id })
    .then(foundRow);
}

/**
 * Pedro's goal asked as one narrow question, its plan written with what each skill settles in it,
 * as the writer a narrow goal's plan owes would leave it.
 */
async function makeGoalNarrow(goalId: string) {
  const goal = foundRow(
    await db.query.goals.findFirst({
      columns: { details: true, language: true },
      where: { id: goalId },
      with: { plan: { columns: { graph: true, id: true } } },
    }),
  );

  if (!goal.plan || !isSeedLanguage(goal.language)) {
    throw new Error("--state narrow-goal needs a persona with a study plan. Try Pedro.");
  }

  const { plan } = goal;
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

  await db.transaction(async (tx) => {
    await tx
      .update(tables.goals)
      .set({
        details: { ...details, ...narrow.details },
        displayName: narrow.title,
        prompt: narrow.prompt,
        title: narrow.title,
      })
      .where(eq(tables.goals.id, goalId))
      .returning()
      .then(foundRow);

    await tx
      .update(tables.plans)
      .set({ connectionsCheckedAt: new Date(), graph: toStoredGraph({ ...graph, skills }) })
      .where(eq(tables.plans.id, plan.id))
      .returning()
      .then(foundRow);
  });
}

/** The copy's newest finished call with a learner turn. */
export async function findSeededCallResult(goalId: string): Promise<string> {
  const call = await db.query.languageConversations.findFirst({
    columns: { id: true },
    orderBy: { endedAt: "desc" },
    where: { goalId, spoke: true, status: "completed" },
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
    await db
      .update(tables.goals)
      .set({ planRevealedAt: null })
      .where(eq(tables.goals.id, goalId))
      .returning({ id: tables.goals.id })
      .then(foundRow);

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
    await writeAnaPhasedExam(db, { goalId, userId });
    return;
  }

  if (state === "notice-unconfirmed") {
    await db
      .update(tables.goals)
      .set({ researchUploadReason: "unverified" })
      .where(eq(tables.goals.id, goalId))
      .returning({ id: tables.goals.id })
      .then(foundRow);

    return;
  }

  await spendAllowance({ kind: state === "lessons-used-up" ? "lessonStart" : "mindMap", userId });
}
