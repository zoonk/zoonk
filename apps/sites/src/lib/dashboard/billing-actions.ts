"use server";

import { confirmCheckout } from "@zoonk/core/brands/billing/confirm-checkout";

export async function confirmCheckoutAction(): Promise<boolean> {
  return confirmCheckout();
}
