import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { ownedRowsVisibleTo } from "../../library/_utils/library-visibility";
import { type GoalDraft } from "../goal-contract";

/** What starts on a company's page goes on its bill, so its courses are the only ones valid there. */
export async function hasValidReferences({
  goals,
  organizationId,
  userId,
}: {
  goals: GoalDraft[];
  organizationId?: string;
  userId: string;
}) {
  const blueprintIds = [...new Set(goals.flatMap((goal) => goal.examBlueprintId ?? []))];
  const courseIds = [...new Set(goals.flatMap((goal) => goal.primaryCourseId ?? []))];

  const [blueprints, courses] = await Promise.all([
    db.$count(
      tables.examBlueprints,
      matching.examBlueprints({ ...ownedRowsVisibleTo(userId), id: { in: [...blueprintIds] } }),
    ),
    db.$count(
      tables.courses,
      matching.courses({
        OR: [{ visibility: "public" }, { userId }],
        id: { in: [...courseIds] },
        ...(organizationId && { organizationId }),
      }),
    ),
  ]);

  return blueprints === blueprintIds.length && courses === courseIds.length;
}
