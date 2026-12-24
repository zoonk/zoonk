import { type ContentFix, and, or, prisma } from "@zoonk/db";
import { EVERYONE, type PrivateTo } from "../../library/private-to";
import { contentFixChangesSchema } from "../contract";
import { type CompanyViewer, findTeamIds, idsIn } from "./company-rows";
import { isForTeam } from "./fix-scope";

type ReadFix = Pick<ContentFix, "batchId" | "changes" | "unitId">;

function namesTeam({ changes, unitId }: ReadFix, teamIds: ReadonlySet<string>): boolean {
  return (
    [unitId, ...idsIn(changes)].some((id) => teamIds.has(id)) ||
    contentFixChangesSchema
      .parse(changes)
      .some((change) => change.op === "create" && isForTeam(change.row))
  );
}

/** Who may open what a change adds, such as a picture: the team alone when its lesson is theirs. */
export async function findFixReaders(fixId: string): Promise<PrivateTo> {
  const fix = await prisma.orm.public.ContentFix.where({ id: fixId })
    .select("batchId", "changes", "organizationId", "unitId")
    .firstOrThrow();

  const { changes, organizationId, unitId } = fix;

  if (!organizationId) {
    return EVERYONE;
  }

  const teamIds = await findTeamIds(prisma, [[changes, unitId]], { organizationId });
  return { ownerId: null, teamId: namesTeam(fix, teamIds) ? organizationId : null };
}

/**
 * Leaves out every row of a batch that touches what only the company's team sees, unless this viewer
 * may. The whole batch goes, since its reason speaks for all of it.
 */
export async function withoutTeamOnly<Row extends { batchId: string }>(
  rows: readonly Row[],
  { organizationId, seesTeam }: CompanyViewer,
): Promise<Row[]> {
  if (seesTeam || rows.length === 0) {
    return [...rows];
  }

  const fixes: ReadFix[] = await prisma.orm.public.ContentFix.where((row) =>
    and(
      or(row.organizationId.eq(organizationId), row.organizationId.isNull()),
      row.batchId.in([...new Set(rows.map((contentFix) => contentFix.batchId))]),
    ),
  )
    .select("batchId", "changes", "unitId")
    .all();

  const teamIds = await findTeamIds(
    prisma,
    fixes.map(({ changes, unitId }) => [changes, unitId]),
    { organizationId },
  );

  const hidden = new Set(fixes.filter((fix) => namesTeam(fix, teamIds)).map((fix) => fix.batchId));

  return rows.filter((row) => !hidden.has(row.batchId));
}
