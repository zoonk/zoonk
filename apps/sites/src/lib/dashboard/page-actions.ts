"use server";

import { changeBrandLogo } from "@zoonk/core/brands/pages/change-brand-logo";
import { drawBrandPiece } from "@zoonk/core/brands/pages/draw-brand-piece";
import { type BrandPageWords } from "@zoonk/core/brands/pages/get-brand-page";
import { refresh } from "next/cache";

export async function changeLogoAction(file: File | null) {
  const { status } = await changeBrandLogo({
    image: file && new Uint8Array(await file.arrayBuffer()),
  });

  if (status === "saved") {
    refresh();
  }

  return { status };
}

/** The piece as a visitor would see it, or what keeps it from being drawn. */
export async function drawPieceAction(piece: NonNullable<BrandPageWords["explorer"]>) {
  return drawBrandPiece({ piece });
}
