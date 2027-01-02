"use server";

import { confirmCheckout } from "@zoonk/core/brands/billing/confirm-checkout";
import { showChange } from "@zoonk/core/cache/show-change";

export async function confirmCheckoutAction(): Promise<boolean> {
  const isConfirmed = await confirmCheckout();

  if (isConfirmed) {
    showChange();
  }

  return isConfirmed;
}
