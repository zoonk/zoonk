"use server";

import { changeContractError } from "@/lib/contracts/contract-outcome";
import { showChange } from "@zoonk/core/cache/show-change";
import { attachContractInvoice } from "@zoonk/core/contracts/change-contract";
import { parseFormField } from "@zoonk/utils/form";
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

  showChange();
  return { error };
}
