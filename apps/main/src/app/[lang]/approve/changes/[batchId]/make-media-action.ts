"use server";

import { makeProposedMedia } from "@zoonk/core/brands/changes/make-proposed-media";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { refresh } from "next/cache";
import { z } from "zod";

const targetSchema = z.strictObject({ batchId: uuidSchema(), organizationId: uuidSchema() });

/** Core checks the person may approve this company's changes. */
export async function makeMediaAction(target: Unchecked<z.input<typeof targetSchema>>) {
  const parsed = targetSchema.safeParse(target);

  if (!parsed.success) {
    await logRefusedInput("makeMediaAction", parsed.error);
    return { status: "invalid" as const };
  }

  const { status } = await makeProposedMedia(parsed.data);

  if (status === "started") {
    refresh();
  }

  return { status };
}
