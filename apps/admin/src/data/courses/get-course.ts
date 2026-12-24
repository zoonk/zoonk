import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";

export async function getCourse(id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  return prisma.orm.public.Course.where({ id }).first();
}
