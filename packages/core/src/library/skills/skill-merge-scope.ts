import { type Filter, type Skill, sameAs } from "@zoonk/db";

/** What two skills must share to be the same skill: who may read them, and who they're written for. */
type MergeScope = Pick<
  Skill,
  | "audience"
  | "country"
  | "language"
  | "organizationId"
  | "ownerId"
  | "targetLanguage"
  | "visibility"
>;

export function sharesMergeScope(duplicate: MergeScope, survivor: MergeScope): boolean {
  return (
    duplicate.audience === survivor.audience &&
    duplicate.country === survivor.country &&
    duplicate.language === survivor.language &&
    duplicate.organizationId === survivor.organizationId &&
    duplicate.ownerId === survivor.ownerId &&
    duplicate.targetLanguage === survivor.targetLanguage &&
    duplicate.visibility === survivor.visibility
  );
}

/** The skills staff may merge this one into. */
export function mergeTargetsOf(duplicate: MergeScope & Pick<Skill, "id">) {
  return {
    audience: sameAs(duplicate.audience),
    country: sameAs(duplicate.country),
    id: { ne: duplicate.id },
    language: duplicate.language,
    mergedIntoId: { isNull: true },
    organizationId: sameAs(duplicate.organizationId),
    ownerId: sameAs(duplicate.ownerId),
    targetLanguage: sameAs(duplicate.targetLanguage),
    visibility: duplicate.visibility,
  } satisfies Filter<"skills">;
}
