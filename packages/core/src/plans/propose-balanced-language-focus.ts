import "server-only";
import { prisma } from "@zoonk/db";
import { isConversationGoal } from "../language/conversations/_utils/planned-unit-calls";
import { BALANCED_LANGUAGE_SOURCE, isBalancedLanguageDue } from "./_utils/balanced-language-due";
import { anyPlanOperationSchema } from "./plan-contract";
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

  const operation = anyPlanOperationSchema.safeParse({
    focus: "balanced",
    kind: "setLanguageFocus",
  });

  if (operation.success) {
    await proposePlanChange({
      approval: "always",
      goalId,
      isDue: ({ goal: current }) => current.userId === userId && isConversationGoal(current),
      operations: [operation.data],
      reason: "",
      retryOnConflict: false,
      source: BALANCED_LANGUAGE_SOURCE,
    });
  }
}
