import "server-only";
import { type OptionSelect } from "@zoonk/ai/tasks/items/item-schemas";
import { and, prisma } from "@zoonk/db";
import { loadLastAnswers } from "../../learner/_utils/answer-per-item";
import { isLowGuessTap } from "../../learner/_utils/placement-guess-rate";
import { getItemAudienceFilter } from "../../library/items/item-field";
import { listItemSetsForSkills } from "../../library/items/item-sets";
import { type QuestionBank } from "../../library/items/question-bank";
import { type BlockCapsule } from "../block-payload";
import { type CapsuleItemCandidate } from "../capsules";
import { type PlanLesson, loadCapsuleSources, pickCapsuleRecordings } from "./load-review-capsules";
import { SESSION_ITEM_FORMATS } from "./session-items";

/** A claim is asked by the tap questions written to confirm it, putting steps in order among them. */
const CLAIM_ITEM_FORMATS = [...SESSION_ITEM_FORMATS, "order"] as const;

/** The goal's field first, then a tap question that's hard to guess, then the least recently answered. */
function byClaimOrder(a: CapsuleItemCandidate, b: CapsuleItemCandidate): number {
  return (
    Number(!a.inField) - Number(!b.inField) ||
    Number(!isLowGuessTap(a)) - Number(!isLowGuessTap(b)) ||
    (a.lastAnsweredAt?.getTime() ?? 0) - (b.lastAnsweredAt?.getTime() ?? 0)
  );
}

/**
 * One capsule per claim still to confirm, in the claims' order, each asking one question about its
 * skill; a listening skill asks one whole recording instead, since text can't stand in for one. A
 * claim with nothing to ask yet has no capsule: it waits for its questions to be written.
 */
export async function loadClaimCapsules({
  bank,
  claimSkillIds,
  examBlueprintId,
  field,
  listeningSkillIds = new Set(),
  picks,
  planLessons,
  recordingReview,
  reserved = new Set(),
  userId,
}: {
  bank: QuestionBank;
  claimSkillIds: readonly string[];
  examBlueprintId: string | null;
  field: string | null;
  listeningSkillIds?: ReadonlySet<string>;
  picks: readonly OptionSelect[];
  planLessons: readonly PlanLesson[];
  recordingReview: { skillIds: readonly string[]; todayStart: Date };
  reserved?: ReadonlySet<string>;
  userId: string;
}): Promise<BlockCapsule[]> {
  if (claimSkillIds.length === 0) {
    return [];
  }

  const listening = claimSkillIds.filter((skillId) => listeningSkillIds.has(skillId));

  const [sources, items, sets] = await Promise.all([
    loadCapsuleSources({ bank, planLessons, skillIds: claimSkillIds }),
    prisma.orm.public.Item.where(
      getItemAudienceFilter({ bank, examBlueprintId, field, picks, userId }),
    )
      .where((row) =>
        and(
          row.format.in([...CLAIM_ITEM_FORMATS]),
          row.id.notIn([...reserved]),
          row.skillId.in(claimSkillIds.filter((skillId) => !listeningSkillIds.has(skillId))),
        ),
      )
      .orderBy((row) => row.id.asc())
      .select("content", "field", "format", "id", "skillId")
      .all(),
    listening.length > 0
      ? listItemSetsForSkills({
          bank,
          examBlueprintId,
          practice: { picks, recordingReview },
          skillIds: listening,
          userId,
        })
      : [],
  ]);

  const lastAnswers = await loadLastAnswers({ itemIds: items.map((item) => item.id), userId });

  const candidates = items
    .map((item) => ({
      content: item.content,
      format: item.format,
      id: item.id,
      inField: field !== null && item.field === field,
      lastAnsweredAt: lastAnswers.get(item.id) ?? null,
      skillId: item.skillId,
    }))
    .toSorted(byClaimOrder);

  const recordings = pickCapsuleRecordings({
    groups: sources.map((source) => ({ skillIds: [source.skillId] })),
    listeningSkillIds,
    recordings: sets.filter(
      (set) => set.kind === "audio" && set.items.every((item) => !reserved.has(item.id)),
    ),
  });

  return sources.flatMap((source, index): BlockCapsule[] => {
    const recording = recordings[index];
    const item = candidates.find((candidate) => candidate.skillId === source.skillId);
    const itemIds = recording?.items.map((question) => question.id) ?? (item ? [item.id] : []);

    if (itemIds.length === 0) {
      return [];
    }

    return [
      {
        format: item?.format === "matchPairs" && !recording ? "matchPairs" : "rapidFire",
        itemIds,
        key: `skill:${source.skillId}`,
        lessonId: source.lessonId,
        skillIds: recording?.skillIds ?? [source.skillId],
        title: source.title,
      },
    ];
  });
}
