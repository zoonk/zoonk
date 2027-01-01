"use server";

import { addFont } from "@zoonk/core/brands/look/add-font";
import { MOST_FONT_FILES } from "@zoonk/core/brands/look/font-limits";
import { readLookAgain } from "@zoonk/core/brands/look/read-look-again";
import { changeBrandLogo } from "@zoonk/core/brands/pages/change-brand-logo";
import { addProductPicture } from "@zoonk/core/brands/products/add-product-picture";
import { showChange } from "@zoonk/core/cache/show-change";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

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

/** Keeps a picture for a product, for the change that puts it there. */
export async function addProductPictureAction(input: Unchecked<{ file: File; productId: string }>) {
  const parsed = z.object({ file: z.instanceof(File), productId: uuidSchema() }).safeParse(input);

  if (!parsed.success) {
    return { status: "notFound" as const };
  }

  const { file, productId } = parsed.data;
  return addProductPicture({ image: new Uint8Array(await file.arrayBuffer()), productId });
}

/** Keeps the files of one typeface, for the look someone publishes with it. */
export async function addFontAction(input: Unchecked<File[]>) {
  const parsed = z.array(z.instanceof(File)).min(1).max(MOST_FONT_FILES).safeParse(input);

  if (!parsed.success) {
    return { status: "tooMany" as const };
  }

  const files = await Promise.all(
    parsed.data.map(async (file) => ({
      bytes: new Uint8Array(await file.arrayBuffer()),
      name: file.name,
    })),
  );

  return addFont({ files });
}

/** What the company's website looks like now. Nothing is published. */
export async function readLookAgainAction() {
  return readLookAgain();
}
