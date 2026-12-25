"use server";

import { changeBrandLogo } from "@zoonk/core/brands/pages/change-brand-logo";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { showChange } from "./show-change";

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
