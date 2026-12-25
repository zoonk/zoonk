import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { db } from "@zoonk/db";

export async function getUserLearningProfile(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  return db.query.userLearningProfiles
    .findFirst({ where: { userId }, with: { activeGoal: { columns: { id: true, title: true } } } })
    .then((row) => row ?? null);
}
