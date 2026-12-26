"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { changeContractError } from "@/lib/contracts/contract-outcome";
import { recordContractPayment } from "@zoonk/core/contracts/change-contract";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";

/** Without a day it's no longer paid. */
export async function recordPaymentAction(formData: FormData): Promise<{ error: string | null }> {
  await assertAdmin();

  const error = changeContractError(
    await recordContractPayment({
      paidOn: parseFormField(formData, "paidOn"),
      paymentId: parseFormField(formData, "paymentId") ?? "",
    }),
  );

  revalidatePath("/schools", "layout");
  return { error };
}
