import { and, prisma } from "@zoonk/db";
import { SECOND_TAKE_KEY_WHERE } from "../../../library/second-takes/second-take-identity";
import { type BrandActor } from "../../_utils/brand-actor";
import { contentSeenBy } from "../../_utils/team-only";

/** The company's lessons that teach the same skills another way, to someone who missed them. */
export async function findOtherWays({
  actor,
  lessonId,
  skillIds,
}: {
  actor: BrandActor;
  lessonId: string;
  skillIds: string[];
}): Promise<{ id: string; title: string }[]> {
  return prisma.orm.public.Lesson.where({
    contentStatus: "completed",
    organizationId: actor.organizationId,
    ownerId: null,
    setAsideAt: null,
    ...contentSeenBy(actor),
  })
    .where(SECOND_TAKE_KEY_WHERE)
    .where((lesson) =>
      and(
        lesson.id.neq(lessonId),
        lesson.skills.some((taught) => taught.skillId.in(skillIds)),
      ),
    )
    .orderBy((row) => row.id.asc())
    .select("id", "title")
    .all();
}
