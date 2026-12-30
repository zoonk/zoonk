import { type TransactionClient, matching, tables } from "@zoonk/db";
import { findNextPosition } from "./page-writes";

type Skills = { ids: readonly string[]; userId: string };

/**
 * Whether these are all theirs, after giving a row to each thing they learned here that had none: it
 * takes its certificate's id, and nobody else sees it until they show it.
 */
export async function claimSkillRows(
  tx: TransactionClient,
  { ids, userId }: Skills,
): Promise<boolean> {
  const wanted = [...new Set(ids)];

  if (wanted.length === 0) {
    return true;
  }

  const rows = await tx.query.profileSkills.findMany({
    columns: { id: true },
    where: { id: { in: wanted }, userId },
  });

  const known = new Set(rows.map(({ id }) => id));
  const missing = wanted.filter((id) => !known.has(id));

  if (missing.length === 0) {
    return true;
  }

  const certificates = await tx.query.certificates.findMany({
    columns: { id: true },
    where: { id: { in: missing }, userId },
  });

  if (certificates.length < missing.length) {
    return false;
  }

  const position = await findNextPosition(tx, { section: "skills", userId });

  await tx
    .insert(tables.profileSkills)
    .values(
      missing.map((id, index) => ({
        certificateId: id,
        id,
        isShown: false,
        position: position + index,
        userId,
      })),
    );

  return true;
}

type Work = { projectId: string | null; roleId: string | null };

function getKey({ projectId, roleId, skillId }: Work & { skillId: string }): string {
  return `${skillId}:${projectId ?? ""}:${roleId ?? ""}`;
}

/** Leaves exactly `next` of the uses `where` covers, and says whether that changed anything. */
async function replaceUses(
  tx: TransactionClient,
  {
    next,
    where,
  }: { next: (Work & { skillId: string })[]; where: { projectId: string } | { skillId: string } },
): Promise<boolean> {
  const uses = await tx.query.profileSkillUses.findMany({ where });
  const wanted = new Map(next.map((use) => [getKey(use), use]));
  const known = new Set(uses.map((use) => getKey(use)));
  const gone = uses.filter((use) => !wanted.has(getKey(use))).map(({ id }) => id);
  const added = [...wanted].filter(([key]) => !known.has(key)).map(([, use]) => use);

  if (gone.length > 0) {
    await tx.delete(tables.profileSkillUses).where(matching.profileSkillUses({ id: { in: gone } }));
  }

  if (added.length > 0) {
    await tx.insert(tables.profileSkillUses).values(added);
  }

  return gone.length + added.length > 0;
}

export async function setProjectSkills(
  tx: TransactionClient,
  { projectId, skillIds }: { projectId: string; skillIds: readonly string[] },
): Promise<boolean> {
  return replaceUses(tx, {
    next: skillIds.map((skillId) => ({ projectId, roleId: null, skillId })),
    where: { projectId },
  });
}

export async function setSkillWork(
  tx: TransactionClient,
  {
    projectIds,
    roleIds,
    skillId,
  }: { projectIds: readonly string[]; roleIds: readonly string[]; skillId: string },
): Promise<boolean> {
  return replaceUses(tx, {
    next: [
      ...projectIds.map((projectId) => ({ projectId, roleId: null, skillId })),
      ...roleIds.map((roleId) => ({ projectId: null, roleId, skillId })),
    ],
    where: { skillId },
  });
}

/** Whether all this work is theirs. */
export async function ownsWork(
  tx: TransactionClient,
  {
    projectIds,
    roleIds,
    userId,
  }: { projectIds: readonly string[]; roleIds: readonly string[]; userId: string },
): Promise<boolean> {
  const [projects, roles] = [new Set(projectIds), new Set(roleIds)];

  const [ownProjects, ownRoles] = await Promise.all([
    projects.size > 0
      ? tx.$count(tables.projects, matching.projects({ id: { in: [...projects] }, userId }))
      : 0,
    roles.size > 0
      ? tx.$count(tables.profileRoles, matching.profileRoles({ id: { in: [...roles] }, userId }))
      : 0,
  ]);

  return ownProjects === projects.size && ownRoles === roles.size;
}
