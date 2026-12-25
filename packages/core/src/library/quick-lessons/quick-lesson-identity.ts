import { type Filter } from "@zoonk/db";
import { scopeCompanyKey, scopeIdentityKey } from "@zoonk/utils/identity-key";
import { type ContentOwner, LIBRARY_OWNER } from "../_utils/content-organization";

export const QUICK_LESSON_MINUTES = 4;

const QUICK_KEY = "quick:";

const QUICK_IDENTITY_PATTERN = /(?:^|:)quick:[\da-f-]{36}$/u;

export function getQuickLessonIdentityKey({
  contentOwner = LIBRARY_OWNER,
  ownerId,
  skillId,
}: {
  contentOwner?: ContentOwner;
  ownerId: string | null;
  skillId: string;
}): string {
  return scopeIdentityKey({
    key: scopeCompanyKey({ ...contentOwner, key: `${QUICK_KEY}${skillId}` }),
    ownerId,
  });
}

export function isQuickLessonIdentityKey(identityKey: string): boolean {
  return QUICK_IDENTITY_PATTERN.test(identityKey);
}

export const QUICK_LESSON_KEY_WHERE = {
  OR: [{ identityKey: { like: `${QUICK_KEY}%` } }, { identityKey: { like: `%:${QUICK_KEY}%` } }],
} satisfies Filter<"lessons">;

export const QUICK_LESSON_KEY_SQL_PATTERN = `(^|:)${QUICK_KEY}`;

export function getSiblingsChapterId(lesson: {
  homeChapterId: string | null;
  identityKey: string;
}): string | null {
  return isQuickLessonIdentityKey(lesson.identityKey) ? null : lesson.homeChapterId;
}
