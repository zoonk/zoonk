import "server-only";
import { type ContentFix, db } from "@zoonk/db";
import { type StoredChange, contentFixChangesSchema } from "../../../content-fixes/contract";
import { type BrandActor } from "../../_utils/brand-actor";
import { isInSetup } from "../../_utils/setup";
import { isWebsite } from "../../documents/contract";
import { isFreeLesson } from "../../lessons/lesson-room";
import { findBrandSubscription } from "../../sites/subscription";

const FREE_WEBSITE_CHANGES: ReadonlySet<string> = new Set([
  "archive",
  "leaveFindings",
  "restore",
  "takeFindings",
]);

/** What a company's page says, shows and is made of. A lesson's content isn't among them. */
const FREE_MODELS: ReadonlySet<StoredChange["model"]> = new Set<StoredChange["model"]>([
  "AcademyCourse",
  "BrandPage",
  "BrandSite",
  "BrandTopic",
  "Organization",
  "Product",
  "ProductWord",
]);

/**
 * A company puts its page right before any plan, and connects the websites it's made from. While it
 * sets up its academy, so is everything else it wants read.
 */
function isFree(change: StoredChange, inSetup: boolean): boolean {
  // Publishing a course puts its lessons on the page.
  if (FREE_MODELS.has(change.model) && change.op !== "publish") {
    return true;
  }

  if (change.model !== "BrandDocument") {
    return false;
  }

  if (change.op === "create") {
    return inSetup || isWebsite(change.row);
  }

  return inSetup || FREE_WEBSITE_CHANGES.has(change.op);
}

type Fix = Parameters<typeof isFreeLesson>[1]["fixes"][number];

/** Whether a person's own edit takes a plan the company doesn't have. */
export async function lacksPlan(
  { organizationId }: Pick<BrandActor, "organizationId">,
  fixes: readonly Fix[],
): Promise<boolean> {
  const inSetup = await isInSetup(organizationId);

  const paid = fixes.filter(({ changes }) => changes.some((change) => !isFree(change, inSetup)));
  return paid.length > 0 && lacksPlanForTool({ organizationId }, paid);
}

/** The same for an AI's proposal, which without a plan is only about the company's one lesson. */
export async function lacksPlanForTool(
  { organizationId }: Pick<BrandActor, "organizationId">,
  fixes: readonly Fix[],
): Promise<boolean> {
  return (
    !(await findBrandSubscription({ organizationId })) &&
    !(await isFreeLesson(db, { fixes, organizationId }))
  );
}

export function toFixes(rows: readonly Pick<ContentFix, "changes" | "unit" | "unitId">[]): Fix[] {
  return rows.map(({ changes, unit, unitId }) => ({
    changes: contentFixChangesSchema.parse(changes),
    unit: { id: unitId, kind: unit },
  }));
}
