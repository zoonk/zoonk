import { db } from "@zoonk/db";
import { SECOND_TAKE_KEY_WHERE } from "../../../library/second-takes/second-take-identity";
import { type BrandActor } from "../../_utils/brand-actor";
import { contentSeenBy } from "../../_utils/team-only";

/** The company's lessons that teach the same skills another way, to someone who missed them. */
export function findOtherWays({
  actor,
  lessonId,
  skillIds,
}: {
  actor: BrandActor;
  lessonId: string;
  skillIds: string[];
}): Promise<{ id: string; title: string }[]> {
  return db.query.lessons.findMany({
    columns: { id: true, title: true },
    orderBy: { id: "asc" },
    where: {
      AND: [SECOND_TAKE_KEY_WHERE, contentSeenBy(actor)],
      contentStatus: "completed",
      id: { ne: lessonId },
      organizationId: actor.organizationId,
      ownerId: { isNull: true },
      setAsideAt: { isNull: true },
      skills: { skillId: { in: [...skillIds] } },
    },
  });
}
