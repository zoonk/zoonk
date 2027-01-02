import "server-only";
import { type ContentFix, db } from "@zoonk/db";
import { type CompanyEditor } from "../../../companies/get-company-editor";
import { type StoredChange, contentFixChangesSchema } from "../../../content-fixes/contract";
import { isAlone } from "../../../teams/is-alone";
import { isInSetup } from "../../_utils/setup";
import { isWebsite } from "../../documents/contract";
import { isFreeLesson } from "../../lessons/lesson-room";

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
type Editor = Pick<CompanyEditor, "organizationId" | "product" | "subscribed">;

/** Whether a person's own edit takes a plan the company doesn't have. */
export async function lacksPlan(editor: Editor, fixes: readonly Fix[]): Promise<boolean> {
  if (editor.subscribed || editor.product === "teams") {
    return lacksPlanForTool(editor, fixes);
  }

  const inSetup = await isInSetup(editor.organizationId);

  const paid = fixes.filter(({ changes }) => changes.some((change) => !isFree(change, inSetup)));
  return paid.length > 0 && lacksPlanForTool(editor, paid);
}

/**
 * The same for an AI's proposal, which without a plan is only about the one lesson a company's page
 * has free. What a company teaches its own people takes one, unless one person is there alone.
 */
export async function lacksPlanForTool(
  { organizationId, product, subscribed }: Editor,
  fixes: readonly Fix[],
): Promise<boolean> {
  if (subscribed) {
    return false;
  }

  return product === "teams"
    ? !(await isAlone(db, organizationId))
    : !(await isFreeLesson(db, { fixes, organizationId }));
}

export function toFixes(rows: readonly Pick<ContentFix, "changes" | "unit" | "unitId">[]): Fix[] {
  return rows.map(({ changes, unit, unitId }) => ({
    changes: contentFixChangesSchema.parse(changes),
    unit: { id: unitId, kind: unit },
  }));
}
