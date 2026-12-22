import "server-only";
import { type ExploreActivityContent } from "../../library/activities/activity-templates";
import { type BrandRefusal, getBrandEditor } from "../_utils/brand-actor";
import { type ExplorerMistake, buildExplorerActivity } from "./explorer-activity";
import { pageExplorerSchema } from "./page-explorer-schema";

/** A piece someone on the team is still editing, as a visitor would get it. It saves nothing. */
export async function drawBrandPiece({
  organizationId,
  piece,
}: {
  organizationId?: string;
  piece: unknown;
}): Promise<
  | BrandRefusal
  | { content: ExploreActivityContent; status: "drawn" }
  | { mistake: ExplorerMistake; status: "undrawable" }
  | { status: "subscriptionNeeded" }
> {
  const editor = await getBrandEditor({ organizationId, role: "member" });

  if (editor.status !== "ready") {
    return editor;
  }

  const parsed = pageExplorerSchema.safeParse(piece);

  if (!parsed.success) {
    return { mistake: "other", status: "undrawable" };
  }

  const drawn = buildExplorerActivity(parsed.data);

  return drawn.ok
    ? { content: drawn.content, status: "drawn" }
    : { mistake: drawn.mistake, status: "undrawable" };
}
