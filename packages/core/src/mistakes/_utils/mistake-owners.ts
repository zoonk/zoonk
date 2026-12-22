import "server-only";
import { prisma } from "@zoonk/db";
import {
  type ContentOwner,
  LESSON_ORGANIZATION_SELECT,
  LIBRARY_OWNER,
  getContentOwner,
} from "../../library/_utils/content-organization";
import { visibleMistakeWhere } from "./visible-mistake";

type MistakeOwners = ReadonlyMap<string, ContentOwner>;

/**
 * Whose question or screen each mistake was made on, so what teaches it again comes from there too.
 * A team's mistake falls back to the library once the learner leaves the team.
 */
export async function loadMistakeOwners({
  mistakeIds,
  userId,
}: {
  mistakeIds: readonly string[];
  userId: string;
}): Promise<MistakeOwners> {
  if (mistakeIds.length === 0) {
    return new Map();
  }

  const mistakes = await prisma.mistake.findMany({
    select: {
      id: true,
      item: { select: { organizationId: true, teamOnly: true } },
      step: {
        select: {
          lesson: { select: { ...LESSON_ORGANIZATION_SELECT, ownerId: true, visibility: true } },
        },
      },
    },
    where: { ...visibleMistakeWhere, id: { in: [...mistakeIds] }, userId },
  });

  const owners = mistakes.map(({ id, item, step }): [string, ContentOwner] => [
    id,
    item ?? (step ? getContentOwner(step.lesson) : LIBRARY_OWNER),
  ]);

  const teamIds = owners.flatMap(([, { organizationId, teamOnly }]) =>
    teamOnly && organizationId ? [organizationId] : [],
  );

  const teams =
    teamIds.length > 0
      ? await prisma.member.findMany({
          select: { organizationId: true },
          where: { organizationId: { in: teamIds }, userId },
        })
      : [];

  const memberOf = new Set(teams.map((team) => team.organizationId));

  return new Map(
    owners.filter(
      ([, { organizationId, teamOnly }]) =>
        !teamOnly || (organizationId !== null && memberOf.has(organizationId)),
    ),
  );
}

export function getMistakeOwner(owners: MistakeOwners, mistakeId: string): ContentOwner {
  return owners.get(mistakeId) ?? LIBRARY_OWNER;
}
