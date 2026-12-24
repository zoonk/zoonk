import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";

export async function getUserLearningProfile(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  return prisma.userLearningProfile.findUnique({
    include: { activeGoal: { select: { id: true, title: true } } },
    where: { userId },
  });
}
