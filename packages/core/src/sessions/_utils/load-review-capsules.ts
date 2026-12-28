import "server-only";
import { type OptionSelect } from "@zoonk/ai/tasks/items/item-schemas";
import { type PlanItem, db } from "@zoonk/db";
import { DAYS_PER_WEEK, MS_PER_DAY } from "@zoonk/utils/date";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { loadLastAnswers } from "../../learner/_utils/answer-per-item";
import { orderReviews } from "../../learner/review-load";
import { EXAM_LANGUAGE_LESSON_WHERE } from "../../library/_utils/exam-language-lesson";
import { getItemAudienceFilter } from "../../library/items/item-field";
import { type ItemSetPick, listItemSetsForSkills } from "../../library/items/item-sets";
import { type QuestionBank, getBankLessonFilter } from "../../library/items/question-bank";
import { SECOND_TAKE_KEY_WHERE } from "../../library/second-takes/second-take-identity";
import { type BlockCapsule } from "../block-payload";
import {
  type CapsuleItemCandidate,
  type DueSkill,
  fillCapsules,
  getCapsuleFormat,
  groupIntoCapsules,
  orderCapsuleItems,
} from "../capsules";
import { SESSION_ITEM_FORMATS } from "./session-items";

type ReviewHorizon = {
  /** The start of the learner's day: what was studied since comes last. */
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

/** Skills a Review looks at: with a couple of questions each, more than enough to fill it. */
const REVIEW_SKILLS = 20;

export type ReviewSkill = { due: boolean; skillId: string };

/**
 * The skills a Review asks about, in order: what's due, then the nearest to it, then what was
 * studied today, which is never due again before tomorrow.
 */
export async function loadReviewSkills({
  horizon: { todayStart, until },
  skillIds,
  userId,
}: {
  horizon: ReviewHorizon;
  skillIds: readonly string[];
  userId: string;
}): Promise<ReviewSkill[]> {
  const rows = await db.query.learnerSkills.findMany({
    where: { due: { isNotNull: true }, reps: { gt: 0 }, skillId: { in: [...skillIds] }, userId },
  });

  const isEarlier = ({ lastReviewedAt }: (typeof rows)[number]) =>
    lastReviewedAt === null || lastReviewedAt < todayStart;

  const order = (some: typeof rows) =>
    orderReviews({ candidates: some.map((row) => ({ memory: row, skillId: row.skillId })), until });

  const earlier = order(rows.filter((row) => isEarlier(row)));
  const today = order(rows.filter((row) => !isEarlier(row)));

  return [
    ...earlier.map(({ due, skillId }) => ({ due, skillId })),
    ...today.map(({ skillId }) => ({ due: false, skillId })),
  ].slice(0, REVIEW_SKILLS);
}

/** How long a question rests before a Review would rather ask another. */
export function getLatelySince(todayStart: Date): Date {
  return new Date(todayStart.getTime() - DAYS_PER_WEEK * MS_PER_DAY);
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

/** As many questions as `cap` leaves room for, never more; listening skills require whole voiced recordings and unaskable capsules remain sealed. */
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
  reviewed,
  skillIds,
  userId,
}: {
  bank: QuestionBank;
  /** How many questions there's room for. */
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
  /** The skills to ask about, in order. */
  reviewed: readonly string[];
  /** Every skill of the plan, which says whose recordings may come up. */
  skillIds: readonly string[];
  userId: string;
}): Promise<BlockCapsule[]> {
  if (cap <= 0 || reviewed.length === 0) {
    return [];
  }

  const listeningIds = reviewed.filter((skillId) => listeningSkillIds.has(skillId));

  const [sources, items, sets] = await Promise.all([
    loadCapsuleSources({ bank, planLessons, skillIds: reviewed }),
    db.query.items.findMany({
      columns: {
        content: true,
        examBlueprintId: true,
        field: true,
        format: true,
        id: true,
        skillId: true,
      },
      orderBy: { id: "asc" },
      where: {
        format: { in: [...SESSION_ITEM_FORMATS] },
        skillId: { in: reviewed.filter((skillId) => !listeningSkillIds.has(skillId)) },
        ...getItemAudienceFilter({ bank, examBlueprintId, field, picks, userId }),
      },
    }),
    listeningIds.length > 0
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
          skillIds: listeningIds,
          userId,
        })
      : [],
  ]);

  const audio = sets.filter((set) => set.kind === "audio");
  const lastAnswers = await loadLastAnswers({ itemIds: items.map((item) => item.id), userId });
  const lately = getLatelySince(horizon.todayStart);
  const isEligible = (id: string) => !reserved.has(id);

  // A question already answered today would come back answered, or be asked twice in a day.
  const candidates: CapsuleItemCandidate[] = items
    .map((item) => ({ item, lastAnsweredAt: lastAnswers.get(item.id) ?? null }))
    .filter(
      ({ item, lastAnsweredAt }) =>
        isEligible(item.id) && (lastAnsweredAt === null || lastAnsweredAt < horizon.todayStart),
    )
    .map(({ item, lastAnsweredAt }) => ({
      answeredLately: lastAnsweredAt !== null && lastAnsweredAt >= lately,
      content: item.content,
      forGoal:
        (field !== null && item.field === field) ||
        (examBlueprintId !== null && item.examBlueprintId === examBlueprintId),
      format: item.format,
      id: item.id,
      lastAnsweredAt,
      skillId: item.skillId,
    }));

  const groups = groupIntoCapsules(sources);

  const heard = audio.filter((set) => set.items.every((item) => isEligible(item.id)));
  const first = pickCapsuleRecordings({ groups, listeningSkillIds, recordings: heard });

  const spare = Map.groupBy(
    heard.filter((set) => !first.includes(set)),
    (set) =>
      groups.find((group) =>
        set.skillIds.some((id) => listeningSkillIds.has(id) && group.skillIds.includes(id)),
      ),
  );

  const latelyAnswered = new Set(
    candidates.flatMap((item) => (item.answeredLately ? [item.id] : [])),
  );

  const fillable = groups.map((group, index) => {
    const ordered = orderCapsuleItems({ candidates, netScoring, skillIds: group.skillIds });
    const heardSets = [...(first[index] ? [first[index]] : []), ...(spare.get(group) ?? [])];

    return {
      ...group,
      heardSets,
      itemIds: ordered.filter((id) => !latelyAnswered.has(id)),
      latelyIds: ordered.filter((id) => latelyAnswered.has(id)),
      recordings: heardSets.map((set) => set.items.map((item) => item.id)),
    };
  });

  return fillCapsules({ cap, capsules: fillable }).map(
    ({ asked, capsule: { heardSets, key, lessonId, title } }) => {
      const askedItems = candidates.filter((item) => asked.includes(item.id));

      const askedSets = heardSets.filter((set) =>
        set.items.some((item) => asked.includes(item.id)),
      );

      return {
        format:
          askedSets.length > 0 ? "rapidFire" : getCapsuleFormat({ asked: askedItems, netScoring }),
        itemIds: asked,
        key,
        lessonId,
        skillIds: [
          ...new Set([
            ...askedSets.flatMap((set) => set.skillIds),
            ...askedItems.map((item) => item.skillId),
          ]),
        ],
        title,
      };
    },
  );
}
