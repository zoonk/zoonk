/** Whose content a change may touch and who reviews it: Zoonk's staff or one company's team. */
export type FixScope = { kind: "company"; organizationId: string } | { kind: "staff" };

export const STAFF_SCOPE: FixScope = { kind: "staff" };

/** The fixes of a scope, as a filter on every read and claim and as what a new fix stores. */
export function ofScope(scope: FixScope): { organizationId: string | null } {
  return { organizationId: scope.kind === "company" ? scope.organizationId : null };
}

/**
 * Whether a row is private to someone this scope doesn't speak for. A company's private row with no
 * owner is its team's, which its team may change and staff may not.
 */
export function isPrivateTo(
  scope: FixScope,
  row: { ownerId: string | null; visibility: string },
): boolean {
  return row.ownerId !== null || (scope.kind === "staff" && row.visibility !== "public");
}
