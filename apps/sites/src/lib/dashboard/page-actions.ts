"use server";

import { undoBrandChanges } from "@zoonk/core/brands/changes/publish-brand-changes";
import { changeBrandLogo } from "@zoonk/core/brands/pages/change-brand-logo";
import { buildExplorerActivity } from "@zoonk/core/brands/pages/explorer-activity";
import { type BrandPageWords } from "@zoonk/core/brands/pages/get-brand-page";
import { type BrandPageEdit, publishBrandPage } from "@zoonk/core/brands/pages/publish-brand-page";
import { refresh } from "next/cache";

export async function publishPageAction(edit: BrandPageEdit) {
  const result = await publishBrandPage({ edit });

  if (result.status === "published") {
    refresh();
  }

  return result;
}

export async function undoChangeAction(batchId: string) {
  const result = await undoBrandChanges({ input: { batchId } });

  const undone =
    result.status === "published" && result.fixes.every((fix) => fix.status === "applied");

  if (undone) {
    refresh();
  }

  return { undone };
}

export async function changeLogoAction(file: File | null) {
  const { status } = await changeBrandLogo({
    image: file && new Uint8Array(await file.arrayBuffer()),
  });

  if (status === "saved") {
    refresh();
  }

  return { status };
}

/** The piece as a visitor would see it, or what keeps it from being drawn. It reads and saves nothing. */
export async function drawPieceAction(explorer: NonNullable<BrandPageWords["explorer"]>) {
  const drawn = buildExplorerActivity(explorer);
  return drawn.ok ? drawn : { mistake: drawn.mistake, ok: drawn.ok };
}
