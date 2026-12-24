import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma, related } from "@zoonk/db";

export async function getUser(id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const user = await prisma.orm.public.User.where({ id })
    .include("accounts", (accounts) => accounts.select("providerId"))
    .include("members", (members) =>
      members.include("organization", (organization) => organization.select("name", "slug")),
    )
    .include("ownedCourses", (courses) => courses.count())
    .include("progress")
    .include("sessions", (sessions) =>
      sessions
        .orderBy((session) => session.updatedAt.desc())
        .limit(1)
        .select("updatedAt"),
    )
    .first();

  return user
    ? {
        ...user,
        members: user.members.map((member) => ({
          ...member,
          organization: related(member.organization),
        })),
      }
    : null;
}
