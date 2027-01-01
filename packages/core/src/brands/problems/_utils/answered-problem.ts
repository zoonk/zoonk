import { type Filter } from "@zoonk/db";

export const OFFERED_PRODUCT = {
  product: { archivedAt: { isNull: true } },
} satisfies Filter<"brandProblemProducts">;
