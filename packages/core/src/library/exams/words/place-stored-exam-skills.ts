import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, and, found, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { revalidateCourseContent } from "../../../cache/revalidate-course-content";
import {
  getExamBlueprintCacheTag,
  getGoalsCacheTag,
  getLearnerModelCacheTag,
} from "../../../cache/tags";
import { type FollowUp } from "../../../follow-ups/follow-up-contract";
import { lockSourceBlueprint } from "../../../plans/_utils/plan-source-publication";
import { readGraphCoverage } from "../../curriculum/check-graph-coverage";
import { toExamOutline } from "../../curriculum/exam-curriculum-outline";
import { hasUnplacedAreas } from "../../curriculum/settle-notice-areas";
import { loadLearnerBlueprint } from "./learner-exam";
import { inLanguage, lockExamPlans } from "./lock-exam-language";
import { renameSettingNames } from "./rename-stored-names";
import {
  listSettledAreaNames,
  renameLessonSubjects,
  settleStoredAreas,
  storedSkills,
} from "./settle-stored-areas";

type Target = Extract<FollowUp, { kind: "placeExamSkills" }>["input"];

export async function readPlacementTarget(
  db: TransactionClient,
  { id, examBlueprintId, language, target }: Target,
  userId: string,
) {
  const row =
    target === "plan"
      ? await db.orm.public.Plan.where({ id })
          .where((plan) =>
            plan.goal.some((goal) =>
              and(
                goal.examBlueprintId.eq(examBlueprintId),
                goal.userId.eq(userId),
                inLanguage(language)(goal),
              ),
            ),
          )
          .select("graph")
          .first()
      : await db.orm.public.ExamSkillGraph.where({ examBlueprintId, id, language })
          .select("graph")
          .first();

  if (!isJsonObject(row?.graph)) {
    return null;
  }

  const blueprint = await loadLearnerBlueprint({ examBlueprintId, language, wording: "store" }, db);
  return blueprint && { graph: row.graph, outline: toExamOutline(blueprint) };
}

async function placeRemainingSkills(
  outline: ReturnType<typeof toExamOutline>,
  skills: ReturnType<typeof storedSkills>,
  userId: string,
  language: string,
) {
  const outside = new Set(
    skills.filter((skill) => hasUnplacedAreas(outline, [skill])).map((skill) => skill.key),
  );

  if (outside.size === 0) {
    return [];
  }

  const stored = await prisma.orm.public.Skill.where((skillRow) =>
    skillRow.id.in(skills.map((skill) => skill.key)),
  )
    .select("description", "id")
    .all();

  const descriptions = new Map(stored.map((skill) => [skill.id, skill.description]));

  const { data } = await readGraphCoverage({
    graph: {
      courses: [],
      skills: skills.map(({ key, area, topics, name }) => ({
        area,
        description: descriptions.get(key) ?? name,
        key,
        name,
        topics,
      })),
    },
    params: {
      analytics: { contentScope: "personal", distinctId: userId },
      examBlueprint: outline,
      goal: outline.name,
      goalKind: "exam",
      language,
    },
    references: [],
  });

  return data.placements.filter((place) => outside.has(place.key));
}

/** Receives the target recorded in the wording transaction, never an id supplied by a client. */
export async function placeStoredExamSkills(target: Target, userId: string) {
  const snapshot = await readPlacementTarget(prisma, target, userId);

  if (!snapshot) {
    return;
  }

  const { graph, outline } = snapshot;
  const skills = storedSkills(graph);

  if (!hasUnplacedAreas(outline, skills)) {
    return;
  }

  const settled = await settleStoredAreas(prisma, { before: graph, graph, outline });

  if (!isJsonObject(settled)) {
    return;
  }

  const placements = await placeRemainingSkills(
    outline,
    storedSkills(settled),
    userId,
    target.language,
  );

  await prisma.transaction(async (tx) => {
    if (target.target === "plan") {
      await lockExamPlans(tx, { examBlueprintId: target.examBlueprintId, planId: target.id });
    } else {
      await lockSourceBlueprint(tx, target.examBlueprintId);
    }

    const current = await readPlacementTarget(tx, target, userId);

    if (!current) {
      return;
    }

    if (!isDeepStrictEqual(snapshot, current)) {
      throw new Error("The exam plan changed during placement.");
    }

    const updated = await settleStoredAreas(tx, {
      before: graph,
      graph: settled,
      outline,
      placements,
    });

    const placed = z.record(z.string(), z.json()).parse(updated);

    if (target.target === "plan") {
      const kept = new Set(storedSkills(placed).map((skill) => skill.key));
      const removed = skills.flatMap((skill) => (kept.has(skill.key) ? [] : [skill.key]));

      if (removed.length > 0) {
        await tx.orm.public.PlanItem.where((planItem) =>
          and(
            planItem.planId.eq(target.id),
            planItem.skillId.in(removed),
            planItem.status.eq("todo"),
          ),
        ).deleteAndCount();
      }

      const { settings } = await tx.orm.public.Plan.where({ id: target.id })
        .select("settings")
        .firstOrThrow();

      const areas = listSettledAreaNames({ after: updated, before: graph });
      const renamed = renameSettingNames(settings, areas);
      await renameLessonSubjects(tx, target.id, areas);

      // A new version retires the Undo of the change before, whose snapshot keeps the old groups.
      await found(
        tx.orm.public.Plan.where({ id: target.id }).updateAll((plan, { fns }) => ({
          graph: placed,
          settings: z.record(z.string(), z.json()).parse(renamed),
          version: fns.add(plan.version, 1),
        })),
      );
    } else {
      await found(
        tx.orm.public.ExamSkillGraph.where({ id: target.id }).updateAll({ graph: placed }),
      );
    }
  });

  revalidateCourseContent([
    getGoalsCacheTag(userId),
    getLearnerModelCacheTag(userId),
    getExamBlueprintCacheTag(target.examBlueprintId),
  ]);
}
