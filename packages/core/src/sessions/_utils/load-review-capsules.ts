import "server-only";
import { type OptionSelect } from "@zoonk/ai/tasks/items/item-schemas";
import { type PlanItem, and, not, param, preparedRead, prisma, related } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { loadLastAnswers, loadRightAnswers } from "../../learner/_utils/answer-per-item";
import { getSkillRetrievability } from "../../learner/fsrs-scheduler";
import { selectDueReviews } from "../../learner/review-load";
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
  /** The start of the exam day in the final stretch, else null. */
  /** The start of the learner's day, so skills already reviewed today wait for tomorrow. */
  todayStart: Date;
  until: Date;
};

/** Final-stretch reviews may use the exam day as their horizon rather than today's end. */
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

const readDueSkills = preparedRead({ skillIds: param.uuids, userId: param.uuid }, (values) =>
  prisma.orm.public.LearnerSkill.where((row) =>
    and(
      row.due.isNotNull(),
      row.reps.gt(0),
      row.skillId.in(values.skillIds),
      row.userId.eq(values.userId),
    ),
  ).prepared.all(),
);

/** In the final stretch, review skills due before the exam early; still wait a local day between reviews of the same skill. */
async function loadDueSkills({
  cap,
  horizon,
  prioritySkillIds,
  skillIds,
  userId,
}: {
  cap: number;
  horizon: ReviewHorizon;
  prioritySkillIds: readonly string[];
  skillIds: readonly string[];
  userId: string;
}) {
  const { todayStart, until } = horizon;

  const rows = await readDueSkills({ skillIds, userId });

  const candidates = rows.filter((row) => !isReviewedSince(row, todayStart));

  const reviewable = new Set(candidates.map((row) => row.skillId));
  const early = prioritySkillIds.filter((id) => reviewable.has(id)).slice(0, cap);
  const remaining = candidates.filter((row) => !early.includes(row.skillId));

  const due = selectDueReviews({
    candidates: remaining.map((row) => ({ memory: row, skillId: row.skillId })),
    cap: cap - early.length,
    until,
  });

  return [...early, ...due.map((candidate) => candidate.skillId)];
}

function isReviewedSince(row: { lastReviewedAt: Date | null }, since: Date): boolean {
  return row.lastReviewedAt !== null && row.lastReviewedAt >= since;
}

async function loadWeakestSkills({
  cap,
  horizon,
  skillIds,
  userId,
}: {
  cap: number;
  horizon: ReviewHorizon;
  skillIds: readonly string[];
  userId: string;
}): Promise<string[]> {
  const rows = await prisma.orm.public.LearnerSkill.where((row) =>
    and(row.reps.gt(0), row.skillId.in([...skillIds]), row.userId.eq(userId)),
  ).all();

  return rows
    .filter((row) => !isReviewedSince(row, horizon.todayStart))
    .map((row) => ({
      recall: getSkillRetrievability({ memory: row, now: horizon.until }) ?? 0,
      skillId: row.skillId,
    }))
    .toSorted((a, b) => a.recall - b.recall)
    .slice(0, cap)
    .map((row) => row.skillId);
}

export type PlanLesson = Pick<PlanItem, "skillId" | "status" | "titleSnapshot"> & {
  lessonId: string;
};

const readSkillNames = preparedRead({ skillIds: param.uuids }, (values) =>
  prisma.orm.public.Skill.where((row) => row.id.in(values.skillIds))
    .select("id", "name")
    .prepared.all(),
);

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
    readSkillNames({ skillIds }),
    prisma.orm.public.LessonSkill.where(getBankLessonFilter(bank))
      .where((row, tools) =>
        and(
          row.lesson.some((lesson) => not(SECOND_TAKE_KEY_WHERE(lesson, tools))),
          row.skillId.in([...skillIds]),
        ),
      )
      .orderBy((row) => row.createdAt.asc())
      .include("lesson", (lesson) => lesson.select("id", "title"))
      .all()
      .then((rows) => rows.map((row) => ({ ...row, lesson: related(row.lesson) }))),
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
  confirmSkillIds = [],
  examBlueprintId,
  field,
  horizon,
  listeningSkillIds = new Set(),
  netScoring,
  picks,
  planLessons,
  repeatOnlyMissed = false,
  reserved = new Set(),
  skillIds,
  userId,
  weakest = false,
}: {
  bank: QuestionBank;
  /** How many skills to review at most. */
  cap: number;
  /** Priority confirmations remain within skillIds and the normal daily cap. */
  confirmSkillIds?: readonly string[];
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
  repeatOnlyMissed?: boolean;
  reserved?: ReadonlySet<string>;
  skillIds: readonly string[];
  userId: string;
  /** If nothing is due, select weakest studied skills instead. */
  weakest?: boolean;
}): Promise<BlockCapsule[]> {
  const dueSkillIds = weakest
    ? await loadWeakestSkills({ cap, horizon, skillIds, userId })
    : await loadDueSkills({ cap, horizon, prioritySkillIds: confirmSkillIds, skillIds, userId });

  if (dueSkillIds.length === 0) {
    return [];
  }

  const dueListeningIds = dueSkillIds.filter((skillId) => listeningSkillIds.has(skillId));

  const [sources, items, sets] = await Promise.all([
    loadCapsuleSources({ bank, planLessons, skillIds: dueSkillIds }),
    prisma.orm.public.Item.where(
      getItemAudienceFilter({ bank, examBlueprintId, field, picks, userId }),
    )
      .where((row) =>
        and(
          row.format.in([...SESSION_ITEM_FORMATS]),
          row.skillId.in(dueSkillIds.filter((skillId) => !listeningSkillIds.has(skillId))),
        ),
      )
      .orderBy((row) => row.id.asc())
      .select("content", "field", "format", "id", "skillId")
      .all(),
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
  const candidateIds = items.map((item) => item.id);

  const [lastAnswers, answeredRight] = await Promise.all([
    loadLastAnswers({ itemIds: candidateIds, userId }),
    repeatOnlyMissed
      ? loadRightAnswers({
          itemIds: [...candidateIds, ...audio.flatMap((set) => set.items.map((item) => item.id))],
          userId,
        })
      : new Set<string>(),
  ]);

  const isEligible = (id: string) => !reserved.has(id) && !answeredRight.has(id);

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
