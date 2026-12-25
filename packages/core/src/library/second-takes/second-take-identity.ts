import { type Filter } from "@zoonk/db";
import { scopeCompanyKey, scopeIdentityKey } from "@zoonk/utils/identity-key";
import { type ContentOwner, LIBRARY_OWNER } from "../_utils/content-organization";

export const SECOND_TAKE_MINUTES = 4;

const SECOND_TAKE_KEY = "retake:";
export const SECOND_TAKE_KEY_WHERE = {
  OR: [
    { identityKey: { like: `${SECOND_TAKE_KEY}%` } },
    { identityKey: { like: `%:${SECOND_TAKE_KEY}%` } },
  ],
} satisfies Filter<"lessons">;
export const SECOND_TAKE_IDENTITY_PATTERN = `(^|:)${SECOND_TAKE_KEY}[0-9a-f-]{36}$`;
const secondTakeIdentity = new RegExp(SECOND_TAKE_IDENTITY_PATTERN, "u");

/** Every company teaches a skill again from its own lessons. */
export function getSecondTakeIdentityKey({
  contentOwner = LIBRARY_OWNER,
  ownerId,
  skillId,
}: {
  contentOwner?: ContentOwner;
  ownerId: string | null;
  skillId: string;
}): string {
  return scopeIdentityKey({
    key: scopeCompanyKey({ ...contentOwner, key: `${SECOND_TAKE_KEY}${skillId}` }),
    ownerId,
  });
}

export function isSecondTakeIdentityKey(identityKey: string): boolean {
  return getSecondTakeSkillId(identityKey) !== null;
}

export function getSecondTakeSkillId(identityKey: string): string | null {
  return secondTakeIdentity.test(identityKey)
    ? (identityKey.split(SECOND_TAKE_KEY).at(-1) ?? null)
    : null;
}
