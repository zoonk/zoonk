import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { prisma } from "@zoonk/db";
import { loadContentFixLocations } from "./content-fix-locations";

const MAX_PENDING = 100;
const MAX_DECIDED = 50;

const listedFix = prisma.orm.public.ContentFix.fragment((fixes) =>
  fixes
    .select(
      "batchId",
      "createdAt",
      "decidedAt",
      "id",
      "reason",
      "revertsId",
      "status",
      "unit",
      "unitId",
    )
    .include("decider", (decider) => decider.select("name"))
    .include("proposer", (proposer) => proposer.select("name"))
    .include("revertedBy", (reverts) =>
      reverts.where({ status: "applied" }).select("id", "status"),
    ),
);

/** Every staff fix waiting for a decision, then the latest decisions. A company reviews its own. */
export const listContentFixes = cacheAdminData(async () => {
  const [pending, decided] = await Promise.all([
    prisma.orm.public.ContentFix.where({ organizationId: null, status: "proposed" })
      .orderBy([(fix) => fix.createdAt.desc(), (fix) => fix.id.desc()])
      .limit(MAX_PENDING)
      .with(listedFix)
      .all(),
    prisma.orm.public.ContentFix.where({ organizationId: null })
      .where((fix) => fix.status.neq("proposed"))
      .orderBy([(fix) => fix.decidedAt.desc(), (fix) => fix.id.desc()])
      .limit(MAX_DECIDED)
      .with(listedFix)
      .all(),
  ]);

  const fixes = [...pending, ...decided];

  const locate = await loadContentFixLocations(fixes);
  const withPlace = (fix: (typeof fixes)[number]) => ({ ...fix, location: locate(fix) });

  return {
    decided: decided.map((fix) => withPlace(fix)),
    pending: pending.map((fix) => withPlace(fix)),
  };
});

export type ContentFixListItem = Awaited<ReturnType<typeof listContentFixes>>["pending"][number];
