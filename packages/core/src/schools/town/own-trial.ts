import { type Filter } from "@zoonk/db";

/** What only somebody who came in starts, unlike a plan our team gives. */
export const OWN_TRIAL = {
  givenById: { isNull: true },
  price: { isNull: true },
} satisfies Filter<"organizationContracts">;
