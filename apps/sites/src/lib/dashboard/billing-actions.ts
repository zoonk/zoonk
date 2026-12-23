"use server";

import { confirmCheckout } from "@zoonk/core/brands/billing/confirm-checkout";
import { refresh } from "next/cache";

export async function confirmCheckoutAction(): Promise<boolean> {
  const isConfirmed = await confirmCheckout();

  if (isConfirmed) {
    refresh();
  }

  return isConfirmed;
}
