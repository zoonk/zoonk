"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { changeContractError } from "@/lib/contracts/contract-outcome";
import { showChange } from "@zoonk/core/cache/show-change";
import { changeContractFacts } from "@zoonk/core/contracts/change-contract";
import { parseFormField } from "@zoonk/utils/form";

const FIELDS = [
  "contactEmail",
  "contactName",
  "contactPhone",
  "contactRole",
  "fileName",
  "fileUrl",
  "notes",
  "orderNumber",
] as const;

export async function changeFactsAction(formData: FormData): Promise<{ error: string | null }> {
  await assertAdmin();

  const error = changeContractError(
    await changeContractFacts({
      contractId: parseFormField(formData, "contractId") ?? "",
      sent: Object.fromEntries(
        FIELDS.map((field) => [field, parseFormField(formData, field) || null]),
      ),
    }),
  );

  showChange();
  return { error };
}
