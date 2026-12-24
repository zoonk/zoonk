import { type TransactionClient, prisma, related } from "@zoonk/db";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type FixScope, isPrivateTo } from "../_utils/fix-scope";
import { PRIVATE_CONTENT, refuse } from "../_utils/resolved-change";

export const questionReaders = prisma.orm.public.Item.fragment((item) =>
  item
    .select("language", "retiredAt", "teamOnly")
    .include("skill", (skill) => skill.select("ownerId", "visibility")),
);

/** Why what's written beside a practice question can't change. */
export function questionPartProblem(
  scope: FixScope,
  item: Parameters<typeof isPrivateQuestion>[1] & { retiredAt: Date | null },
): string | undefined {
  if (isPrivateQuestion(scope, item)) {
    return PRIVATE_CONTENT;
  }

  return item.retiredAt ? "Practice no longer asks that question." : undefined;
}

/** A team's question is its company's to change, never staff's or another learner's. */
export function isPrivateQuestion(
  scope: FixScope,
  item: { skill: { ownerId: string | null; visibility: string } | null; teamOnly: boolean },
): boolean {
  return isPrivateTo(scope, related(item.skill)) || (scope.kind === "staff" && item.teamOnly);
}

/**
 * A practice question a fix may change on its own. A set's questions share one passage, and a
 * question a current screen asks is the same question as that screen, so those change with it.
 */
export async function loadBankItem(
  db: TransactionClient,
  {
    allowAskedCheck = false,
    id,
    scope,
  }: { allowAskedCheck?: boolean; id: string; scope: FixScope },
) {
  const item = await db.orm.public.Item.where({ id })
    .include("skill", (skill) => skill.select("ownerId", "visibility"))
    .include("steps", (steps) => steps.where(CURRENT_STEPS).count())
    .first();

  if (!item) {
    return refuse(`No Item with id ${id}.`);
  }

  if (isPrivateQuestion(scope, item)) {
    return refuse(PRIVATE_CONTENT);
  }

  if (item.retiredAt) {
    return refuse(`Item ${id} is retired, so practice no longer asks it.`);
  }

  if (item.setId) {
    return refuse(
      "This question belongs to a set that shares one passage; it changes with its set, not alone.",
    );
  }

  if (item.format === "multipleChoice" && item.steps > 0) {
    return allowAskedCheck
      ? { item, ok: true as const }
      : refuse("A lesson screen supplies this question. Fix the lesson screen.");
  }

  return item.steps > 0
    ? refuse(
        "A current lesson screen asks this question, so it stays asked: fix it in place with Item set in the same fix as that screen's Step set.",
      )
    : { item, ok: true as const };
}
