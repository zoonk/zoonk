import "server-only";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { claimLookWork } from "./claim-look-work";
import { type CompanyFont } from "./draw-look";
import { type FontRefusal, type SentFont, keepFont } from "./keep-font";
import { readTypefaceName } from "./typeface-name";

type AddedFont = { font: CompanyFont; status: "added" } | FontRefusal;

/** Internal: the caller checked who asks, and counted it before getting the files. */
export async function addFontFor(organizationId: string, sent: SentFont): Promise<AddedFont> {
  const kept = await keepFont({ ...sent, organizationId });

  if ("status" in kept) {
    return kept;
  }

  revalidateCacheTags([brandTeamTag(organizationId)]);
  return { font: kept, status: "added" };
}

/** Keeps a typeface an admin sends, for their page to wear once they publish it. */
export async function addFont({
  files,
  organizationId,
}: {
  files: readonly { bytes: Uint8Array; name: string }[];
  organizationId?: string;
}): Promise<AddedFont | BrandRefusal | { status: "limited" }> {
  const actor = await getBrandActor({ organizationId, role: "admin" });

  if (actor.status !== "ready") {
    return actor;
  }

  return (await claimLookWork(actor.organizationId, "font"))
    ? addFontFor(actor.organizationId, {
        files: files.map(({ bytes }) => ({ bytes })),
        name: readTypefaceName(files[0]?.name ?? ""),
      })
    : { status: "limited" };
}
