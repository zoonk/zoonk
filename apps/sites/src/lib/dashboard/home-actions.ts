"use server";

import { HOME_CARDS } from "@zoonk/core/brands/numbers/home-cards";
import { putAwayHomeCard } from "@zoonk/core/brands/numbers/put-away-card";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

const cardSchema = z.enum(HOME_CARDS);

export async function putAwayHomeCardAction(card: Unchecked<string>) {
  const parsed = cardSchema.safeParse(card);

  if (!parsed.success) {
    await logRefusedInput("putAwayHomeCardAction", parsed.error);
    return { status: "refused" as const };
  }

  return putAwayHomeCard({ card: parsed.data });
}
