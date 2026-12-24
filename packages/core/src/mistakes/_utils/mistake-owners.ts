import "server-only";
import { and, prisma, related } from "@zoonk/db";
import {
  type ContentOwner,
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

  const mistakes = await prisma.orm.public.Mistake.where(visibleMistakeWhere)
    .where((row) => and(row.id.in([...mistakeIds]), row.userId.eq(userId)))
    .select("id")
    .include("item", (item) => item.select("organizationId", "teamOnly"))
    .include("step", (step) =>
      step
        .select("id")
        .include("lesson", (lesson) => lesson.select("organizationId", "ownerId", "visibility")),
    )
    .all();

  const owners = mistakes.map(({ id, item, step }): [string, ContentOwner] => [
    id,
    item ?? (step ? getContentOwner(related(step.lesson)) : LIBRARY_OWNER),
  ]);

  const teamIds = owners.flatMap(([, { organizationId, teamOnly }]) =>
    teamOnly && organizationId ? [organizationId] : [],
  );

  const teams =
    teamIds.length > 0
      ? await prisma.orm.public.Member.where((row) =>
          and(row.organizationId.in(teamIds), row.userId.eq(userId)),
        )
          .select("organizationId")
          .all()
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
