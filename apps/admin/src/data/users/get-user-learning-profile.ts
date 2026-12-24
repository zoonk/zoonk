import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";

export async function getUserLearningProfile(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  return prisma.orm.public.UserLearningProfile.where({ userId })
    .include("activeGoal", (goal) => goal.select("id", "title"))
    .first();
}
