import "server-only";
import { type SkillTest, type TransactionClient, db, foundRow, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { claimUsageInTransaction } from "../entitlements/_utils/claim-usage-in-transaction";
import { getEntitlementViewerFor } from "../entitlements/_utils/entitlement-viewer";
import { getCallTimeLeft } from "../entitlements/_utils/evaluate-usage";
import { countUsage } from "../entitlements/_utils/usage-counts";
import { lockUsageForViewer } from "../entitlements/_utils/usage-lock";
import { getLiveCallReservationMicros } from "../entitlements/limits";
import { areLiveCallsAvailable } from "../language/conversations/_utils/live-call-providers";
import { conversationScenarioSchema } from "../language/conversations/conversation-contract";
import { type SkillTestTarget, passRules } from "./skill-test-contract";

async function contentFor(tx: TransactionClient, id: string) {
  const { content } = foundRow(
    await tx.query.items.findFirst({ columns: { content: true }, where: { heldFor: "test", id } }),
  );

  return isJsonObject(content) ? content : null;
}
export async function writingTask(sitting: SkillTest) {
  const prompt = (await contentFor(db, foundRow(sitting.questions[0]).id))?.writingPrompt;

  if (typeof prompt !== "string") {
    throw new TypeError("Missing writing task");
  }

  return prompt;
}
export async function reserveTalk(
  tx: TransactionClient,
  userId: string,
  language: string,
  target: Extract<SkillTestTarget, { kind: "languageLevel" }>,
  questions: SkillTest["questions"],
) {
  if (!areLiveCallsAvailable()) {
    return { status: "paused" as const };
  }

  const viewer = await getEntitlementViewerFor(userId, tx);

  if (!viewer) {
    return { status: "unauthorized" as const };
  }

  const scenario = conversationScenarioSchema.parse(
    (await contentFor(tx, foundRow(questions[passRules.questionsPerSkill]).id))?.scenario,
  );

  await lockUsageForViewer({ transaction: tx, userId });
  const now = new Date();
  const seconds = passRules.callSeconds;
  const kind = "conversation";
  const counts = await countUsage({ client: tx, kind, now, userId });

  const left = getCallTimeLeft({
    tier: viewer.tier,
    usedLast30Days: counts.secondsLast30Days,
    usedToday: counts.secondsToday,
  });

  if (left && left.seconds < seconds) {
    return {
      decision: {
        limit: {
          limit: left.limit,
          period: left.period,
          resource: "callSeconds" as const,
          tier: viewer.tier,
        },
        status: "limitReached" as const,
      },
      status: "refused" as const,
    };
  }

  const { id } = foundRow(
    await tx
      .insert(tables.languageConversations)
      .values({
        kind: "practice",
        language,
        level: target.level,
        minutes: seconds / 60,
        scenario,
        targetLanguage: target.targetLanguage,
        titleSnapshot: scenario.title,
        userId,
      })
      .returning({ id: tables.languageConversations.id }),
  );

  const { decision } = await claimUsageInTransaction({
    costMicros: getLiveCallReservationMicros(seconds),
    generated: false,
    kind,
    now,
    seconds,
    targetId: id,
    transaction: tx,
    viewer,
  });

  if (decision.status === "unauthorized") {
    return decision;
  }

  return decision.status === "allowed"
    ? { id, status: "reserved" as const }
    : { decision, status: "refused" as const };
}
