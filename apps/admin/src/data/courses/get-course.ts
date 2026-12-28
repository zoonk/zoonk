import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { db } from "@zoonk/db";

export async function getCourse(id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  return db.query.courses
    .findFirst({
      where: { id },
      with: {
        examBlueprint: { columns: { id: true, name: true } },
        organization: { columns: { slug: true } },
      },
    })
    .then((row) => row ?? null);
}
