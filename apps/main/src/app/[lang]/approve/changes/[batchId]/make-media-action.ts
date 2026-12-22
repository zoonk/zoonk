"use server";

import { makeProposedMedia } from "@zoonk/core/brands/changes/make-proposed-media";
import { refresh } from "next/cache";

/** Core checks the person may approve this company's changes. */
export async function makeMediaAction(target: { batchId: string; organizationId: string }) {
  const { status } = await makeProposedMedia(target);

  if (status === "started") {
    refresh();
  }

  return { status };
}
