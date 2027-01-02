import { sameAs } from "@zoonk/db";
import { type CompanyProduct } from "../../companies/get-company-editor";
import { COMPANY_WRITER, STAFF_WRITER } from "../../library/courses/whole-course";
import { ZOONK_TEAMS_SLUG } from "../../teams/zoonk-company";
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
      /** What it may change: a team's courses and documents, or a public page's too. */
      product: CompanyProduct;
      /** Whoever makes or approves it runs the company, so it may take out a course people have. */
      runs?: boolean;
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

/**
 * Whether a lesson is our own Teams company's, whose courses every company may give. It's the one company whose
 * lessons staff write.
 */
export function isOurTeamsLesson(lesson: { organization: { slug: string } | null }): boolean {
  return lesson.organization?.slug === ZOONK_TEAMS_SLUG;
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

export const ONLY_THEIR_PEOPLE =
  "audience: leave it out. Everything here is for the company's own people.";

/** Who a new course or document is for. Null: a company that trains its people asked for a public one. */
export function toAudience({
  asked,
  scope,
}: {
  asked?: "public" | "team";
  scope: FixScope;
}): "public" | "team" | null {
  if (scope.kind === "company" && scope.product === "teams") {
    return asked === "public" ? null : "team";
  }

  return asked ?? "public";
}

export function toWriter(scope: FixScope): typeof COMPANY_WRITER | typeof STAFF_WRITER {
  return scope.kind === "company" ? COMPANY_WRITER : STAFF_WRITER;
}
