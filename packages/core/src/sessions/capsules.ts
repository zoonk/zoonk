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
  /** Set in the learner's field (work and career goals): asked before general questions. */
  inField?: boolean;
  lastAnsweredAt: Date | null;
  skillId: string;
};

/** The questions a Review asks one after another. */
export const RAPID_FIRE_ITEM_FORMATS = [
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

/** Questions not asked this week first, then the learner's field, then the ones read at a glance. */
const REVIEW_RANKS = [false, true].flatMap((answeredLately) =>
  [true, false].flatMap((inField) =>
    [true, false].map((light) => ({ answeredLately, inField, light })),
  ),
);

function getReviewRank(item: CapsuleItemCandidate): number {
  const light = isLight(item);

  return REVIEW_RANKS.findIndex(
    (rank) =>
      rank.answeredLately === Boolean(item.answeredLately) &&
      rank.inField === Boolean(item.inField) &&
      rank.light === light,
  );
}

function byReviewOrder(a: CapsuleItemCandidate, b: CapsuleItemCandidate): number {
  return (
    getReviewRank(a) - getReviewRank(b) ||
    (a.lastAnsweredAt?.getTime() ?? 0) - (b.lastAnsweredAt?.getTime() ?? 0)
  );
}

/** Every question a capsule could ask, in the order it asks them: the first in review order, then one per skill in turn. */
export function orderCapsuleItems({
  candidates,
  netScoring,
  skillIds,
}: {
  candidates: readonly CapsuleItemCandidate[];
  netScoring: boolean;
  skillIds: readonly string[];
}): { format: CapsuleFormat; itemIds: string[] } {
  const ordered = candidates
    .filter((item) => skillIds.includes(item.skillId))
    .toSorted(byReviewOrder);

  const firstStatement = netScoring ? ordered.find((item) => item.format === "trueFalse") : null;

  const first =
    firstStatement ??
    ordered.find((item) =>
      item.format === "matchPairs" ? isLight(item) : RAPID_FIRE_FORMATS.has(item.format),
    ) ??
    ordered.find((item) => item.format === "matchPairs");

  if (!first) {
    return { format: "rapidFire", itemIds: [] };
  }

  const usable = ordered.filter((item) =>
    firstStatement ? item.format === "trueFalse" : RAPID_FIRE_FORMATS.has(item.format),
  );

  const orderedSkills = [first.skillId, ...skillIds.filter((skillId) => skillId !== first.skillId)];

  // Review order holds across the skills: one skill's second question never waits for another's lesser one.
  const inTurn = REVIEW_RANKS.flatMap((_, rank) =>
    interleave(
      orderedSkills.map((skillId) =>
        usable.filter((item) => item.skillId === skillId && getReviewRank(item) === rank),
      ),
    ),
  );

  const board = first.format === "matchPairs" ? [first] : [];
  const itemIds = [...board, ...inTurn].map((item) => item.id);

  if (firstStatement) {
    return { format: "swipe", itemIds };
  }

  return { format: board.length === itemIds.length ? "matchPairs" : "rapidFire", itemIds };
}

type FillableCapsule = { itemIds: readonly string[]; recordingIds: readonly string[] };

/**
 * Which questions of each capsule fill `cap`: a few from each in turn, then one more at a time while
 * there's room, so a learner with few topics still gets a full Review. A recording is asked whole.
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
      toEntries(capsule, [...capsule.recordingIds, ...capsule.itemIds.slice(0, CAPSULE_QUESTIONS)]),
    ),
  }).flat();

  const taken = new Set(opening.map(({ id }) => id));

  const more = interleave(
    capsules.map((capsule) =>
      toEntries(
        capsule,
        capsule.itemIds.filter((id) => !taken.has(id)),
      ),
    ),
  ).slice(0, cap - opening.length);

  const asked = Map.groupBy([...opening, ...more], ({ capsule }) => capsule);

  return capsules.flatMap((capsule) => {
    const entries = asked.get(capsule) ?? [];
    return entries.length > 0 ? [{ asked: entries.map(({ id }) => id), capsule }] : [];
  });
}
