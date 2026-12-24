import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";

export async function getUser(id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  return prisma.user.findUnique({
    include: {
      _count: { select: { ownedCourses: true } },
      accounts: { select: { providerId: true } },
      members: { include: { organization: { select: { name: true, slug: true } } } },
      progress: true,
      sessions: { orderBy: { updatedAt: "desc" }, select: { updatedAt: true }, take: 1 },
    },
    where: { id },
  });
}
