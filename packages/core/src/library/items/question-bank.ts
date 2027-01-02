import { type Filter, sameAs } from "@zoonk/db";
import { type ContentStage } from "@zoonk/db/enums";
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
  /** The age its content is written for; null is zoonk.com's. */
  stage: ContentStage | null;
  viewerId: string | null;
};

/** Zoonk's own questions, for a read or a goal with no course. */
export const LIBRARY_BANK: QuestionBank = {
  owner: LIBRARY_OWNER,
  owners: new Map(),
  stage: null,
  viewerId: null,
};

export function companyBank(owner: ContentOwner, viewerId: string | null = null): QuestionBank {
  return { owner, owners: new Map(), stage: null, viewerId };
}

/** The questions a lesson's own readers may be asked. */
export function lessonBank({
  owner,
  stage,
}: {
  owner: ContentOwner;
  stage: ContentStage | null;
}): QuestionBank {
  return { ...companyBank(owner), stage };
}

/** Whose a question written for this skill is. */
export function getQuestionOwner(bank: QuestionBank, skillId: string): ContentOwner {
  return bank.owners.get(skillId)?.[0] ?? bank.owner;
}

/** Rows of `skillId`, split by whose they are. */
function bySkillOwner<T extends object>(
  bank: QuestionBank,
  toFilter: (organizationId: string | null) => T,
) {
  const exceptions = [...bank.owners];

  if (exceptions.length === 0) {
    return toFilter(bank.owner.organizationId);
  }

  const groups = Map.groupBy(
    exceptions.flatMap(([skillId, owners]) => owners.map((owner) => ({ owner, skillId }))),
    ({ owner }) => owner.organizationId,
  );

  return {
    OR: [
      {
        AND: [toFilter(bank.owner.organizationId)],
        skillId: { notIn: exceptions.map(([skillId]) => skillId) },
      },
      ...[...groups].map(([organizationId, group]) => ({
        AND: [toFilter(organizationId)],
        skillId: { in: group.map(({ skillId }) => skillId) },
      })),
    ],
  };
}

/** A question only the company's members may be asked, whoever holds it already. */
export function itemsReadableBy(viewerId: string | null) {
  return {
    AND: [
      { OR: [{ heldFor: { isNull: true } }, { heldFor: "mock" }] },
      viewerId ? { OR: [{ teamOnly: false }, teamRowsVisibleTo(viewerId)] } : { teamOnly: false },
    ],
  } satisfies Filter<"items">;
}

export function getBankFilter(bank: QuestionBank) {
  return {
    AND: [
      bySkillOwner(bank, (organizationId) => ({ organizationId: sameAs(organizationId) })),
      itemsReadableBy(bank.viewerId),
      { stage: sameAs(bank.stage) },
    ],
  } satisfies Filter<"items">;
}

/** `ChapterSkill` rows whose chapter teaches its skill for the bank's goal. */
export function getBankChapterFilter(bank: QuestionBank) {
  return bySkillOwner(bank, (organizationId) => ({
    chapter: { organizationId: sameAs(organizationId) },
  }));
}

/** `LessonSkill` rows whose lesson teaches its skill for the bank's goal. */
export function getBankLessonFilter(bank: QuestionBank) {
  return bySkillOwner(bank, (organizationId) => ({
    lesson: { organizationId: sameAs(organizationId), stage: sameAs(bank.stage) },
  }));
}
