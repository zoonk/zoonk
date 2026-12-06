import "server-only";
import { prisma } from "@zoonk/db";
import { isConversationGoal } from "../language/conversations/_utils/planned-unit-calls";
import { isBalancedLanguageDue } from "./_utils/balanced-language-due";
import { BALANCED_LANGUAGE_SOURCE } from "./plan-change-contract";
import { proposePlanChange } from "./propose-plan-change";

export async function proposeBalancedLanguageFocus({
  goalId,
  userId,
}: {
  goalId: string;
  userId: string;
}) {
  const goal = await prisma.goal.findFirst({ where: { id: goalId, status: "active", userId } });

  if (!goal || !(await isBalancedLanguageDue({ db: prisma, goal, now: new Date() }))) {
    return;
  }

  await proposePlanChange({
    approval: "always",
    goalId,
    isDue: ({ goal: current }) => current.userId === userId && isConversationGoal(current),
    operations: [{ focus: "balanced", kind: "setLanguageFocus" }],
    reason: "",
    retryOnConflict: false,
    source: BALANCED_LANGUAGE_SOURCE,
  });
}
