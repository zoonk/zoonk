import { type Filter, and, or } from "@zoonk/db";
import {
  type ContentOwner,
  LIBRARY_OWNER,
  teamRowsVisibleTo,
} from "../_utils/content-organization";

/**
 * Whose questions and lessons a goal uses: those of the course that teaches each skill, never
 * another company's or, for a company's course, the library's.
 */
export type QuestionBank = {
  /** Owners of the skills whose courses aren't all `owner`'s. */
  owners: ReadonlyMap<string, readonly ContentOwner[]>;
  owner: ContentOwner;
  viewerId: string | null;
};

/** Zoonk's own questions, for a read or a goal with no course. */
export const LIBRARY_BANK: QuestionBank = {
  owner: LIBRARY_OWNER,
  owners: new Map(),
  viewerId: null,
};

/** Every question is Zoonk's own, whoever asks. */
export function isLibraryBank({ owner, owners }: QuestionBank): boolean {
  return owner.organizationId === null && owners.size === 0;
}

export function companyBank(owner: ContentOwner, viewerId: string | null = null): QuestionBank {
  return { owner, owners: new Map(), viewerId };
}

/** Whose a question written for this skill is. */
export function getQuestionOwner(bank: QuestionBank, skillId: string): ContentOwner {
  return bank.owners.get(skillId)?.[0] ?? bank.owner;
}

type Condition = ReturnType<Filter<"Item">>;
type SkillColumn = Pick<Parameters<Filter<"Item">>[0], "skillId">["skillId"];

/** Rows of `skillId`, split by whose they are. */
function bySkillOwner({
  bank,
  isOwnedBy,
  skillId,
}: {
  bank: QuestionBank;
  isOwnedBy: (organizationId: string | null) => Condition;
  skillId: SkillColumn;
}): Condition {
  const exceptions = [...bank.owners];

  if (exceptions.length === 0) {
    return isOwnedBy(bank.owner.organizationId);
  }

  const groups = Map.groupBy(
    exceptions.flatMap(([id, owners]) => owners.map((owner) => ({ id, owner }))),
    ({ owner }) => owner.organizationId,
  );

  return or(
    and(isOwnedBy(bank.owner.organizationId), skillId.notIn(exceptions.map(([id]) => id))),
    ...[...groups].map(([organizationId, group]) =>
      and(isOwnedBy(organizationId), skillId.in(group.map(({ id }) => id))),
    ),
  );
}

/** A question only the company's members may be asked, whoever holds it already. */
export function itemsReadableBy(viewerId: string | null): Filter<"Item"> {
  return (item) =>
    viewerId
      ? or(item.teamOnly.eq(false), teamRowsVisibleTo(viewerId)(item))
      : item.teamOnly.eq(false);
}

export function getBankFilter(bank: QuestionBank): Filter<"Item"> {
  return (item, tools) =>
    and(
      bySkillOwner({
        bank,
        isOwnedBy: (organizationId) => item.organizationId.eq(organizationId),
        skillId: item.skillId,
      }),
      itemsReadableBy(bank.viewerId)(item, tools),
    );
}

/** `ChapterSkill` rows whose chapter teaches its skill for the bank's goal. */
export function getBankChapterFilter(bank: QuestionBank): Filter<"ChapterSkill"> {
  return (tag) =>
    bySkillOwner({
      bank,
      isOwnedBy: (organizationId) => tag.chapter.some({ organizationId }),
      skillId: tag.skillId,
    });
}

/** `LessonSkill` rows whose lesson teaches its skill for the bank's goal. */
export function getBankLessonFilter(bank: QuestionBank): Filter<"LessonSkill"> {
  return (tag) =>
    bySkillOwner({
      bank,
      isOwnedBy: (organizationId) => tag.lesson.some({ organizationId }),
      skillId: tag.skillId,
    });
}
