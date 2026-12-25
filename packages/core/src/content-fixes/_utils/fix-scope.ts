import { sameAs } from "@zoonk/db";
import { COMPANY_WRITER, STAFF_WRITER } from "../../library/courses/whole-course";
import { PRIVATE_CONTENT } from "./resolved-change";

/**
 * Whose content a change may touch and who reviews it: Zoonk's staff or one company's team. Without
 * `seesTeam`, what only the team sees is like what isn't there.
 */
export type FixScope =
  | {
      /** Someone's own edit, so no model runs for it unless they asked, such as for a picture. */
      byHand?: boolean;
      kind: "company";
      organizationId: string;
      seesTeam: boolean;
    }
  | { kind: "staff" };

export const STAFF_SCOPE: FixScope = { kind: "staff" };

/** The company whose fixes a scope holds, as a new fix stores it. Zoonk's own have none. */
export function scopeOrganizationId(scope: FixScope): string | null {
  return scope.kind === "company" ? scope.organizationId : null;
}

/** The fixes of a scope, as a filter on every read and claim. */
export function ofScope(scope: FixScope) {
  return { organizationId: sameAs(scopeOrganizationId(scope)) };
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

type OwnedRow = Parameters<typeof isPrivateTo>[1];

export function privateProblem(
  scope: FixScope,
  ...rows: readonly (OwnedRow | null)[]
): string | undefined {
  return rows.some((row) => row && isPrivateTo(scope, row)) ? PRIVATE_CONTENT : undefined;
}

/** Whether a new row is for the team alone, before it exists to be asked. */
export function isForTeam(row: unknown): boolean {
  return typeof row === "object" && row !== null && "audience" in row && row.audience === "team";
}

export function toWriter(scope: FixScope): typeof COMPANY_WRITER | typeof STAFF_WRITER {
  return scope.kind === "company" ? COMPANY_WRITER : STAFF_WRITER;
}
