import { type TransactionClient } from "@zoonk/db";
import "server-only";
import { isAutomatedTestRequest } from "@zoonk/utils/automated-test";
import { safeAsync } from "@zoonk/utils/error";
import { headers } from "next/headers";
import { type GoalDraft } from "../goal-contract";

async function isAutomatedTestCall(): Promise<boolean> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- Outside a request there are no headers, so no test device sent it.
  const { data: requestHeaders } = await safeAsync(() => headers());
  return isAutomatedTestRequest(requestHeaders);
}

/**
 * Google Play's pre-launch robots tap the same example goals on every upload. Their goal copies the
 * laid-out plan a non-learner account (staff, or an earlier robot) already has for the same goal,
 * as a shared plan link would, so research and the skill graph aren't paid for again and its
 * lessons and placement questions are the library's ones already written. The robot still walks
 * every screen. With no such plan yet, its goal is built as anyone's is.
 */
export async function findAutomatedTestPlanId(
  tx: TransactionClient,
  {
    draft,
    hasMaterial,
    startsCourse,
  }: {
    draft: GoalDraft;
    /** Material and a course make a plan of their own, so another goal's plan wouldn't fit. */
    hasMaterial: boolean;
    startsCourse: boolean;
  },
): Promise<string | undefined> {
  if (draft.kind === "explain" || hasMaterial || startsCourse || !(await isAutomatedTestCall())) {
    return undefined;
  }

  const plan = await tx.plan.findFirst({
    orderBy: { createdAt: "desc" },
    select: { id: true },
    where: {
      goal: {
        kind: draft.kind,
        language: draft.language,
        // A card's goals share its words, so their title, exam or language tells them apart.
        ...(draft.kind === "exam" && { examBlueprintId: draft.examBlueprintId ?? null }),
        ...(draft.kind === "language" && { targetLanguage: draft.targetLanguage }),
        prompt: { equals: draft.prompt.trim(), mode: "insensitive" },
        status: { not: "archived" },
        title: { equals: draft.title.trim(), mode: "insensitive" },
        user: { analyticsDisabled: true },
      },
      items: { some: {} },
    },
  });

  return plan?.id;
}
