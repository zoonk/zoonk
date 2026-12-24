"use server";

import { changeBrandLogo } from "@zoonk/core/brands/pages/change-brand-logo";
import { drawBrandPiece } from "@zoonk/core/brands/pages/draw-brand-piece";
import { type BrandPageWords } from "@zoonk/core/brands/pages/get-brand-page";
import { showChange } from "@zoonk/core/cache/show-change";
import { type Unchecked } from "@zoonk/utils/unchecked";

export async function changeLogoAction(file: Unchecked<File | null>) {
  if (file !== null && !(file instanceof File)) {
    return { status: "unreadable" as const };
  }

  const { status } = await changeBrandLogo({
    image: file && new Uint8Array(await file.arrayBuffer()),
  });

  if (status === "saved") {
    showChange();
  }

  return { status };
}

/** The piece as a visitor would see it, or what keeps it from being drawn. */
export async function drawPieceAction(piece: Unchecked<NonNullable<BrandPageWords["explorer"]>>) {
  return drawBrandPiece({ piece });
}
