import "server-only";
import { type TransactionClient, and, related } from "@zoonk/db";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { awardCourseCertificates } from "../../../certificates/_utils/award-course-certificate";
import { awardLanguageLevelCertificates } from "../../../certificates/_utils/award-language-certificates";
import { getBand } from "../level-test-rules";

export async function skipConfirmedLanguageLessons({
  through,
  goalId,
  now,
  topicIds,
  tx,
}: {
  through: CefrLevel | null;
  topicIds?: ReadonlySet<string>;
  goalId: string;
  now: Date;
  tx: TransactionClient;
}): Promise<string[]> {
  if (!through || topicIds?.size === 0) {
    return [];
  }

  const items = await tx.orm.public.PlanItem.where({ kind: "lesson", status: "todo" })
    .where((item) => item.plan.some({ goalId }))
    .select("id")
    .include("lesson", (lesson) =>
      lesson
        .select("id")
        .include("skills", (skills) =>
          skills.select("skillId").include("skill", (skill) => skill.select("cefrLevel", "id")),
        ),
    )
    .all();

  const ids = items.flatMap(({ id, lesson }) => {
    const topics = (lesson?.skills ?? []).map((row) => related(row.skill));

    return topics.length > 0 &&
      topics.every(
        (skill) =>
          skill.cefrLevel !== null &&
          getBand(skill.cefrLevel) <= getBand(through) &&
          (topicIds === undefined || topicIds.has(skill.id)),
      )
      ? [id]
      : [];
  });

  if (ids.length === 0) {
    return [];
  }

  const finished = await tx.orm.public.PlanItem.where((planItem) =>
    and(planItem.id.in(ids), planItem.status.eq("todo")),
  )
    .select("id", "kind", "planId")
    .updateAll({ completedAt: now, status: "testedOut" });

  await awardLanguageLevelCertificates(tx, { finished });
  await awardCourseCertificates(tx, { finished });

  return finished.map(({ id }) => id);
}
