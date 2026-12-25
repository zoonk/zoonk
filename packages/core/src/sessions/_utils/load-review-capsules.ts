import "server-only";
import { type OptionSelect } from "@zoonk/ai/tasks/items/item-schemas";
import { type PlanItem, db } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { loadLastAnswers } from "../../learner/_utils/answer-per-item";
import { selectDueReviews } from "../../learner/review-load";
import { EXAM_LANGUAGE_LESSON_WHERE } from "../../library/_utils/exam-language-lesson";
import { getItemAudienceFilter } from "../../library/items/item-field";
import { type ItemSetPick, listItemSetsForSkills } from "../../library/items/item-sets";
import { type QuestionBank, getBankLessonFilter } from "../../library/items/question-bank";
import { SECOND_TAKE_KEY_WHERE } from "../../library/second-takes/second-take-identity";
import { type BlockCapsule } from "../block-payload";
import {
  type CapsuleItemCandidate,
  type DueSkill,
  groupIntoCapsules,
  pickCapsuleItems,
} from "../capsules";
import { SESSION_ITEM_FORMATS } from "./session-items";

type ReviewHorizon = {
  /** The start of the learner's day, so skills already reviewed today wait for tomorrow. */
  todayStart: Date;
  until: Date;
};

export function getReviewHorizon({
  localDate,
  timeZone,
}: {
  /** The learner-local date, as a UTC-midnight label. */
  localDate: Date;
  timeZone: string;
}): ReviewHorizon {
  return {
    todayStart: getStartOfLocalDay({ localDate, timeZone }),
    until: getStartOfLocalDay({ localDate: new Date(localDate.getTime() + MS_PER_DAY), timeZone }),
  };
}

async function loadDueSkills({
  cap,
  horizon,
  skillIds,
  userId,
}: {
  cap: number;
  horizon: ReviewHorizon;
  skillIds: readonly string[];
  userId: string;
}) {
  const { todayStart, until } = horizon;

  const rows = await db.query.learnerSkills.findMany({
    where: { due: { isNotNull: true }, reps: { gt: 0 }, skillId: { in: [...skillIds] }, userId },
  });

  const due = selectDueReviews({
    candidates: rows
      .filter((row) => row.lastReviewedAt === null || row.lastReviewedAt < todayStart)
      .map((row) => ({ memory: row, skillId: row.skillId })),
    cap,
    until,
  });

  return due.map((candidate) => candidate.skillId);
}

export type PlanLesson = Pick<PlanItem, "skillId" | "status" | "titleSnapshot"> & {
  lessonId: string;
};

/** Prefer a finished teaching lesson over a later unstarted lesson that happens to share the skill. */
export async function loadCapsuleSources({
  bank,
  planLessons,
  skillIds,
}: {
  bank: QuestionBank;
  planLessons: readonly PlanLesson[];
  skillIds: readonly string[];
}): Promise<DueSkill[]> {
  const [skills, lessonSkills] = await Promise.all([
    db.query.skills.findMany({
      columns: { id: true, name: true },
      where: { id: { in: [...skillIds] } },
    }),
    db.query.lessonSkills.findMany({
      orderBy: { createdAt: "asc" },
      where: {
        AND: [getBankLessonFilter(bank)],
        lesson: { NOT: { OR: [SECOND_TAKE_KEY_WHERE, EXAM_LANGUAGE_LESSON_WHERE] } },
        skillId: { in: [...skillIds] },
      },
      with: { lesson: { columns: { id: true, title: true } } },
    }),
  ]);

  const planLessonIds = new Set(planLessons.map((lesson) => lesson.lessonId));

  const studiedLessonIds = new Set(
    planLessons.flatMap((lesson) => (lesson.status === "done" ? [lesson.lessonId] : [])),
  );

  return skillIds.map((skillId) => {
    const taught = [
      ...lessonSkills
        .filter((row) => row.skillId === skillId)
        .map((row) => ({ lessonId: row.lessonId, title: row.lesson.title })),
      ...planLessons
        .filter((lesson) => lesson.skillId === skillId)
        .map((lesson) => ({ lessonId: lesson.lessonId, title: lesson.titleSnapshot })),
    ];

    const name = skills.find((skill) => skill.id === skillId)?.name ?? "";

    const source =
      taught.find((row) => studiedLessonIds.has(row.lessonId)) ??
      taught.find((row) => planLessonIds.has(row.lessonId)) ??
      taught[0];

    return { lessonId: source?.lessonId ?? null, skillId, title: source?.title ?? name };
  });
}

/** Each recording may appear in only one capsule; unheard first, then least recently heard. */
export function pickCapsuleRecordings({
  groups,
  listeningSkillIds,
  recordings,
}: {
  groups: readonly { skillIds: readonly string[] }[];
  listeningSkillIds: ReadonlySet<string>;
  recordings: readonly ItemSetPick[];
}): (ItemSetPick | null)[] {
  return groups.reduce<(ItemSetPick | null)[]>((picked, group) => {
    const recording = recordings.find(
      (set) =>
        !picked.includes(set) &&
        set.skillIds.some(
          (skillId) => listeningSkillIds.has(skillId) && group.skillIds.includes(skillId),
        ),
    );

    picked.push(recording ?? null);
    return picked;
  }, []);
}

/** At most the daily review cap; listening skills require whole voiced recordings and unaskable capsules remain sealed. */
export async function loadReviewCapsules({
  bank,
  cap,
  examBlueprintId,
  field,
  horizon,
  listeningSkillIds = new Set(),
  netScoring,
  picks,
  planLessons,
  reserved = new Set(),
  skillIds,
  userId,
}: {
  bank: QuestionBank;
  /** How many skills to review at most. */
  cap: number;
  /** The goal's exam: other exams' questions never come up in a review. */
  examBlueprintId: string | null;
  /** The goal's field: its questions come first, other fields' never. */
  field: string | null;
  horizon: ReviewHorizon;
  /** Listening-only capsules require recordings; text cannot substitute. */
  listeningSkillIds?: ReadonlySet<string>;
  netScoring: boolean;
  picks: readonly OptionSelect[];
  /** Prefer completed lessons when naming a capsule. */
  planLessons: readonly PlanLesson[];
  reserved?: ReadonlySet<string>;
  skillIds: readonly string[];
  userId: string;
}): Promise<BlockCapsule[]> {
  const dueSkillIds = await loadDueSkills({ cap, horizon, skillIds, userId });

  if (dueSkillIds.length === 0) {
    return [];
  }

  const dueListeningIds = dueSkillIds.filter((skillId) => listeningSkillIds.has(skillId));

  const [sources, items, sets] = await Promise.all([
    loadCapsuleSources({ bank, planLessons, skillIds: dueSkillIds }),
    db.query.items.findMany({
      columns: { content: true, field: true, format: true, id: true, skillId: true },
      orderBy: { id: "asc" },
      where: {
        format: { in: [...SESSION_ITEM_FORMATS] },
        skillId: { in: dueSkillIds.filter((skillId) => !listeningSkillIds.has(skillId)) },
        ...getItemAudienceFilter({ bank, examBlueprintId, field, picks, userId }),
      },
    }),
    dueListeningIds.length > 0
      ? listItemSetsForSkills({
          bank,
          examBlueprintId,
          practice: {
            picks,
            recordingReview: {
              skillIds: skillIds.filter((id) => listeningSkillIds.has(id)),
              todayStart: horizon.todayStart,
            },
          },
          skillIds: dueListeningIds,
          userId,
        })
      : [],
  ]);

  const audio = sets.filter((set) => set.kind === "audio");
  const lastAnswers = await loadLastAnswers({ itemIds: items.map((item) => item.id), userId });
  const isEligible = (id: string) => !reserved.has(id);

  const candidates: CapsuleItemCandidate[] = items
    .filter((item) => isEligible(item.id))
    .map((item) => ({
      content: item.content,
      format: item.format,
      id: item.id,
      inField: field !== null && item.field === field,
      lastAnsweredAt: lastAnswers.get(item.id) ?? null,
      skillId: item.skillId,
    }));

  const groups = groupIntoCapsules(sources);

  const recordings = pickCapsuleRecordings({
    groups,
    listeningSkillIds,
    recordings: audio.filter((set) => set.items.every((item) => isEligible(item.id))),
  });

  return groups
    .map((group, index) => {
      const { format, itemIds } = pickCapsuleItems({
        candidates,
        netScoring,
        skillIds: group.skillIds,
      });

      const recording = recordings[index];
      const asked = candidates.filter((item) => itemIds.includes(item.id));

      return {
        ...group,
        format,
        itemIds: [...(recording?.items.map((item) => item.id) ?? []), ...itemIds],
        skillIds: [
          ...new Set([...(recording?.skillIds ?? []), ...asked.map((item) => item.skillId)]),
        ],
      };
    })
    .filter((capsule) => capsule.itemIds.length > 0);
}
