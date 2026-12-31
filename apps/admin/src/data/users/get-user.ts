import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { db, eq, tables } from "@zoonk/db";

export async function getUser(id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [user, ownedCourses] = await Promise.all([
    db.query.users.findFirst({
      where: { id },
      with: {
        accounts: { columns: { providerId: true } },
        members: { with: { organization: { columns: { name: true, slug: true } } } },
        profile: { columns: { adultOn: true, publishedAt: true } },
        progress: true,
        sessions: { columns: { updatedAt: true }, limit: 1, orderBy: { updatedAt: "desc" } },
      },
    }),
    db.$count(tables.courses, eq(tables.courses.userId, id)),
  ]);

  return user ? { ...user, totals: { ownedCourses } } : null;
}
