"use server";

import { changeContractError } from "@/lib/contracts/contract-outcome";
import { attachContractInvoice } from "@zoonk/core/contracts/change-contract";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";
import { storeContractFileAction } from "./store-contract-file";

export async function attachInvoiceAction(formData: FormData): Promise<{ error: string | null }> {
  const { error: refused, file } = await storeContractFileAction(formData);

  if (!file) {
    return { error: refused };
  }

  const error = changeContractError(
    await attachContractInvoice({
      paymentId: parseFormField(formData, "paymentId") ?? "",
      sent: file,
    }),
  );

  revalidatePath("/schools", "layout");
  return { error };
}
