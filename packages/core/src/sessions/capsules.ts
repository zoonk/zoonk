import { MATCH_SIDE_TARGET } from "@zoonk/ai/tasks/items/item-schemas";
import { type ItemFormat } from "@zoonk/db";
import { toGraphemes } from "@zoonk/utils/graphemes";
import { interleave } from "@zoonk/utils/interleave";
import { isJsonObject } from "@zoonk/utils/json";
import { segmentWords } from "@zoonk/utils/string";
import { isLightQuestion } from "../library/items/item-reading";
import { takeWholeGroups } from "./question-cap";

/** Swipe capsules use net scoring for exams where wrong answers cancel right ones. */
export const CAPSULE_FORMATS = ["rapidFire", "matchPairs", "swipe"] as const;

export type CapsuleFormat = (typeof CAPSULE_FORMATS)[number];

const CAPSULE_QUESTIONS = 3;
const MATCH_LABEL_HEADROOM = 1.25;
export const MAX_MATCH_LABEL_LENGTH = Math.ceil(MATCH_SIDE_TARGET * MATCH_LABEL_HEADROOM);
const MAX_MATCH_LABEL_WORDS = 5;
export const MAX_LIGHT_MATCH_PAIRS = 5;

export type DueSkill = { lessonId: string | null; skillId: string; title: string };

export type CapsuleGroup = {
  key: string;
  lessonId: string | null;
  skillIds: string[];
  title: string;
};

export type CapsuleItemCandidate = {
  content: unknown;
  format: ItemFormat;
  id: string;
  /** Answered in the last week: asked again only when nothing else is left. */
  answeredLately?: boolean;
  /** Written for the learner's field or exam: asked before general questions. */
  forGoal?: boolean;
  lastAnsweredAt: Date | null;
  skillId: string;
};

/** The questions a Review asks one after another. */
const RAPID_FIRE_ITEM_FORMATS = [
  "multipleChoice",
  "trueFalse",
  "numeric",
] as const satisfies ItemFormat[];

const RAPID_FIRE_FORMATS = new Set<ItemFormat>(RAPID_FIRE_ITEM_FORMATS);

function getCapsuleKey(skill: DueSkill): string {
  return skill.lessonId ?? `skill:${skill.skillId}`;
}

/** Keep capsules in urgency order; a skill without a teaching lesson gets its own capsule. */
export function groupIntoCapsules(skills: readonly DueSkill[]): CapsuleGroup[] {
  const keys = [...new Set(skills.map((skill) => getCapsuleKey(skill)))];

  return keys.map((key) => {
    const members = skills.filter((skill) => getCapsuleKey(skill) === key);
    const first = members[0];

    return {
      key,
      lessonId: first?.lessonId ?? null,
      skillIds: members.map((skill) => skill.skillId),
      title: first?.title ?? "",
    };
  });
}

export function isShortMatchLabel(label: unknown): boolean {
  if (typeof label !== "string") {
    return false;
  }

  const text = label.trim();

  return (
    Boolean(text) &&
    toGraphemes(text).length <= MAX_MATCH_LABEL_LENGTH &&
    segmentWords(text).length <= MAX_MATCH_LABEL_WORDS
  );
}

/** A quick review board has at most five pairs of labels that fit a phone's half column. @internal */
function isLightMatch(content: unknown): boolean {
  return (
    isJsonObject(content) &&
    Array.isArray(content.pairs) &&
    content.pairs.length >= 2 &&
    content.pairs.length <= MAX_LIGHT_MATCH_PAIRS &&
    content.pairs.every(
      (pair) => isJsonObject(pair) && isShortMatchLabel(pair.left) && isShortMatchLabel(pair.right),
    )
  );
}

function isLight(item: CapsuleItemCandidate): boolean {
  if (item.format === "matchPairs") {
    return isLightMatch(item.content);
  }

  return RAPID_FIRE_FORMATS.has(item.format) && isLightQuestion(item.content);
}

/**
 * Questions not asked this week first, then the ones read at a glance, so a Review takes minutes,
 * then those written for the learner's field or exam.
 */
const REVIEW_RANKS = [false, true].flatMap((answeredLately) =>
  [true, false].flatMap((light) =>
    [true, false].map((forGoal) => ({ answeredLately, forGoal, light })),
  ),
);

function getReviewRank(item: CapsuleItemCandidate): number {
  const light = isLight(item);

  return REVIEW_RANKS.findIndex(
    (rank) =>
      rank.answeredLately === Boolean(item.answeredLately) &&
      rank.forGoal === Boolean(item.forGoal) &&
      rank.light === light,
  );
}

type RankedItem = { item: CapsuleItemCandidate; rank: number };

function isBoard({ item }: RankedItem): boolean {
  return item.format === "matchPairs";
}

function byReviewOrder(a: RankedItem, b: RankedItem): number {
  return (
    a.rank - b.rank ||
    (a.item.lastAnsweredAt?.getTime() ?? 0) - (b.item.lastAnsweredAt?.getTime() ?? 0)
  );
}

/**
 * Every question a capsule could ask, in the order it asks them: the first in review order, then
 * one per skill in turn. An exam whose wrong answers cancel right ones asks its statements first.
 */
export function orderCapsuleItems({
  candidates,
  netScoring,
  skillIds,
}: {
  candidates: readonly CapsuleItemCandidate[];
  netScoring: boolean;
  skillIds: readonly string[];
}): string[] {
  const ordered = candidates
    .filter((item) => skillIds.includes(item.skillId))
    .map((item) => ({ item, rank: getReviewRank(item) }))
    .toSorted(byReviewOrder);

  const usable = ordered.filter(({ item }) => RAPID_FIRE_FORMATS.has(item.format));

  const first =
    ordered.find((entry) =>
      isBoard(entry) ? REVIEW_RANKS[entry.rank]?.light : usable.includes(entry),
    ) ?? ordered.find((entry) => isBoard(entry));

  const statements = netScoring ? usable.filter(({ item }) => item.format === "trueFalse") : [];
  const board = first && isBoard(first) && statements.length === 0 ? [first] : [];

  const skills = skillIds.toSorted(
    (a, b) => Number(b === first?.item.skillId) - Number(a === first?.item.skillId),
  );

  // Review order holds across the skills: one skill's second question never waits for another's lesser one.
  const takeInTurn = (entries: readonly RankedItem[]) =>
    REVIEW_RANKS.flatMap((_, rank) =>
      interleave(
        skills.map((skillId) =>
          entries.filter((entry) => entry.rank === rank && entry.item.skillId === skillId),
        ),
      ),
    );

  return [
    ...board,
    ...takeInTurn(statements),
    ...takeInTurn(usable.filter((entry) => !statements.includes(entry))),
  ].map(({ item }) => item.id);
}

/** Only a capsule of statements alone is scored net, so a mixed one is asked like any other. */
export function getCapsuleFormat({
  asked,
  netScoring,
}: {
  asked: readonly Pick<CapsuleItemCandidate, "format">[];
  netScoring: boolean;
}): CapsuleFormat {
  if (asked.length > 0 && netScoring && asked.every(({ format }) => format === "trueFalse")) {
    return "swipe";
  }

  return asked.length > 0 && asked.every(({ format }) => format === "matchPairs")
    ? "matchPairs"
    : "rapidFire";
}

type FillableCapsule = {
  itemIds: readonly string[];
  /** The ones answered in the last week, asked only when every capsule's others run out. */
  latelyIds: readonly string[];
  /** Each one's questions, asked together or not at all. */
  recordings: readonly (readonly string[])[];
};

/**
 * Which questions of each capsule fill `cap`: a few from each in turn, then one more at a time while
 * there's room, so a learner with few topics still gets a full Review. More recordings come only
 * when there aren't enough other questions.
 */
export function fillCapsules<Capsule extends FillableCapsule>({
  cap,
  capsules,
}: {
  cap: number;
  capsules: readonly Capsule[];
}): { asked: string[]; capsule: Capsule }[] {
  const toEntries = (capsule: Capsule, ids: readonly string[]) =>
    ids.map((id) => ({ capsule, id }));

  const opening = takeWholeGroups({
    cap,
    groups: capsules.map((capsule) =>
      toEntries(capsule, [
        ...(capsule.recordings[0] ?? []),
        ...capsule.itemIds.slice(0, CAPSULE_QUESTIONS),
      ]),
    ),
  }).flat();

  const taken = new Set(opening.map(({ id }) => id));

  const single = [
    ...interleave(
      capsules.map((capsule) =>
        toEntries(
          capsule,
          capsule.itemIds.filter((id) => !taken.has(id)),
        ),
      ),
    ),
    ...interleave(capsules.map((capsule) => toEntries(capsule, capsule.latelyIds))),
  ];

  const heard: typeof opening = [];

  for (const capsule of capsules) {
    for (const ids of capsule.recordings.filter(([id]) => id && !taken.has(id))) {
      const room = cap - opening.length - heard.length;

      if (room > single.length && ids.length <= room) {
        heard.push(...toEntries(capsule, ids));
      }
    }
  }

  const more = [...heard, ...single].slice(0, cap - opening.length);
  const asked = Map.groupBy([...opening, ...more], ({ capsule }) => capsule);

  return capsules.flatMap((capsule) => {
    const entries = asked.get(capsule) ?? [];
    return entries.length > 0 ? [{ asked: entries.map(({ id }) => id), capsule }] : [];
  });
}
