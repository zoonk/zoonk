"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { changeContractError } from "@/lib/contracts/contract-outcome";
import { declineContract } from "@zoonk/core/contracts/change-contract";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export async function declineRequestAction(formData: FormData): Promise<{ error: string | null }> {
  await assertAdmin();

  const error = changeContractError(
    await declineContract({
      contractId: parseFormField(formData, "contractId") ?? "",
      why: parseFormField(formData, "why") || null,
    }),
  );

  if (error) {
    return { error };
  }

  revalidatePath("/schools", "layout");
  redirect("/schools");
}
