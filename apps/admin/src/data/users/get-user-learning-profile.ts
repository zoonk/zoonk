import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { prisma } from "@zoonk/db";

export const getUserLearningProfile = cacheAdminData(async (userId: string) =>
  prisma.orm.public.UserLearningProfile.where({ userId })
    .include("activeGoal", (goal) => goal.select("id", "title"))
    .first(),
);
