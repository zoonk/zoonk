import "server-only";
import { db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { getLearnerModelCacheTag, siteTag } from "../../cache/tags";
import { getLearnerScope } from "../../learner/_utils/learner-scope";
import { getMasteryState } from "../../learner/mastery-state";

export type KnownOpeningLines =
  | { lineIds: string[]; status: "ready" }
  | { status: "notFound" | "unauthorized" };

/** What `lines` ask for that someone has: every skill a line needs, as one language teaches it. */
function listKnown({
  known,
  lines,
}: {
  known: ReadonlySet<string>;
  lines: readonly { id: string; skills: readonly { skill: { id: string; language: string } }[] }[];
}): string[] {
  return lines.flatMap(({ id, skills }) => {
    const languages = new Set(skills.map(({ skill }) => skill.language));

    const isKnown = [...languages].some((language) =>
      skills.every(({ skill }) => skill.language !== language || known.has(skill.id)),
    );

    return isKnown ? [id] : [];
  });
}

/**
 * Which of a job's requirements the person already learned, in any of their plans. Only they read it:
 * the company never learns who has what.
 */
export async function getKnownOpeningLines({
  openingId,
}: {
  openingId: string;
}): Promise<KnownOpeningLines> {
  "use cache: private";

  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" };
  }

  cacheTag(getLearnerModelCacheTag(learner.userId));

  const opening = isUuid(openingId)
    ? await db.query.brandOpenings.findFirst({
        columns: { organizationId: true },
        where: {
          id: openingId,
          ...(learner.organizationId && { organizationId: learner.organizationId }),
          organization: {
            brandSite: {
              claimedAt: { isNotNull: true },
              removedAt: { isNull: true },
              state: "ready",
            },
          },
        },
        with: {
          lines: {
            columns: { id: true },
            where: { skills: true },
            with: { skills: { with: { skill: { columns: { id: true, language: true } } } } },
          },
        },
      })
    : undefined;

  if (!opening) {
    return { status: "notFound" };
  }

  cacheTag(siteTag(opening.organizationId));
  const { lines } = opening;
  const skillIds = lines.flatMap(({ skills }) => skills.map(({ skill }) => skill.id));

  if (skillIds.length === 0) {
    return { lineIds: [], status: "ready" };
  }

  const memories = await db.query.learnerSkills.findMany({
    where: { skillId: { in: skillIds }, userId: learner.userId },
  });

  const known = new Set(
    memories
      .filter((memory) => ["mastered", "solid"].includes(getMasteryState(memory)))
      .map(({ skillId }) => skillId),
  );

  return { lineIds: listKnown({ known, lines }), status: "ready" };
}
