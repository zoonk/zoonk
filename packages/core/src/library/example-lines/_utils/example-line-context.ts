import "server-only";
import { createHash } from "node:crypto";
import { type TransactionClient, prisma } from "@zoonk/db";
import { currentFactsWhere } from "../../../memory/_utils/memory-fact-view";
import { memorySourceSchema } from "../../../memory/memory-contract";
import { readLessonPreferences } from "../../../profile/sayings/_utils/lesson-lens";

export type ExampleLineContext = {
  learnerHomeCountry: string | null;
  facts: { id: string; statement: string }[];
  goal: string | null;
  key: string;
  preferences: string[];
};

async function findEligibleFacts({
  client,
  memoryEnabled,
  userId,
}: {
  client: TransactionClient;
  memoryEnabled: boolean;
  userId: string;
}) {
  if (!memoryEnabled) {
    return [];
  }

  const facts = await client.orm.public.MemoryFact.where(
    currentFactsWhere({ now: new Date(), userId }),
  )
    .where({ sensitive: false })
    .select("id", "sourceRef", "statement")
    .all();

  return facts.flatMap(({ id, sourceRef, statement }) => {
    const source = memorySourceSchema.safeParse(sourceRef);

    return source.success && source.data.kind === "profile" && source.data.id === "learningSupport"
      ? []
      : [{ id, statement }];
  });
}

function hashContext({
  facts,
  goal,
  learnerHomeCountry,
  preferences,
}: Omit<ExampleLineContext, "key">): string {
  const statements = facts.map((fact) => fact.statement).toSorted();
  // Lines saved before learners could say where they live keep their key while they still haven't.
  const home = learnerHomeCountry ? { learnerHomeCountry } : {};

  return createHash("sha256")
    .update(
      JSON.stringify({
        goal,
        ...home,
        plainWords: false,
        statements,
        ...(preferences.length > 0 && { preferences }),
      }),
    )
    .digest("hex");
}

export async function loadExampleLineContext({
  client = prisma,
  userId,
}: {
  client?: TransactionClient;
  userId: string;
}): Promise<ExampleLineContext | null> {
  const profile = await client.orm.public.UserLearningProfile.where({ userId })
    .include("activeGoal", (activeGoal) => activeGoal.select("status", "title"))
    .first();

  const active = profile?.activeGoal?.status === "active";

  const [facts, lens] = await Promise.all([
    findEligibleFacts({ client, memoryEnabled: profile?.memoryEnabled ?? true, userId }),
    readLessonPreferences({ client, goalId: active ? profile.activeGoalId : null, userId }),
  ]);

  if (facts.length === 0 && lens.length === 0) {
    return null;
  }

  const context = {
    facts,
    goal: active ? (profile.activeGoal?.title ?? null) : null,
    learnerHomeCountry: profile?.homeCountry ?? null,
    preferences: lens.map((item) => item.text),
  };

  return { ...context, key: hashContext(context) };
}
