"use server";

import { settleCheckout } from "@zoonk/core/brands/billing/settle-checkout";
import { refresh } from "next/cache";

export async function settleCheckoutAction(): Promise<boolean> {
  const settled = await settleCheckout();

  if (settled) {
    refresh();
  }

  return settled;
}
