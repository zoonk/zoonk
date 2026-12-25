import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { db, desc } from "@zoonk/db";
import { loadContentFixLocations } from "./_utils/content-fix-locations";

const MAX_PENDING = 100;
const MAX_DECIDED = 50;

const fixSelect = {
  columns: {
    batchId: true,
    createdAt: true,
    decidedAt: true,
    id: true,
    reason: true,
    revertsId: true,
    status: true,
    unit: true,
    unitId: true,
  },
  with: {
    decider: { columns: { name: true } },
    proposer: { columns: { name: true } },
    revertedBy: { columns: { id: true, status: true }, where: { status: "applied" } },
  },
} as const;

/** Every staff fix waiting for a decision, then the latest decisions. A company reviews its own. */
export async function listContentFixes() {
  "use cache: private";
  await requireAdminRouteAccess();

  const [pending, decided] = await Promise.all([
    db.query.contentFixes.findMany({
      ...fixSelect,
      limit: MAX_PENDING,
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: { organizationId: { isNull: true }, status: "proposed" },
    }),
    db.query.contentFixes.findMany({
      ...fixSelect,
      limit: MAX_DECIDED,
      orderBy: (row) => [desc(row.decidedAt), desc(row.id)],
      where: { organizationId: { isNull: true }, status: { ne: "proposed" } },
    }),
  ]);

  const fixes = [...pending, ...decided];

  const locate = await loadContentFixLocations(fixes);
  const withPlace = (fix: (typeof fixes)[number]) => ({ ...fix, location: locate(fix) });

  return {
    decided: decided.map((fix) => withPlace(fix)),
    pending: pending.map((fix) => withPlace(fix)),
  };
}

export type ContentFixListItem = Awaited<ReturnType<typeof listContentFixes>>["pending"][number];
