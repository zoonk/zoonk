import { prisma } from "@zoonk/db";
import { type CompanyAuthor } from "../../../companies/get-company-editor";
import { SECOND_TAKE_KEY_WHERE } from "../../../library/second-takes/second-take-identity";
import { contentSeenBy } from "../../_utils/team-only";

/** The company's lessons that teach the same skills another way, to someone who missed them. */
export function findOtherWays({
  actor,
  lessonId,
  skillIds,
}: {
  actor: CompanyAuthor;
  lessonId: string;
  skillIds: string[];
}): Promise<{ id: string; title: string }[]> {
  return prisma.lesson.findMany({
    orderBy: { id: "asc" },
    select: { id: true, title: true },
    where: {
      AND: [SECOND_TAKE_KEY_WHERE, contentSeenBy(actor)],
      contentStatus: "completed",
      id: { not: lessonId },
      organizationId: actor.organizationId,
      ownerId: null,
      setAsideAt: null,
      skills: { some: { skillId: { in: skillIds } } },
    },
  });
}
