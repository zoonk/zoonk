"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { changeContractError } from "@/lib/contracts/contract-outcome";
import { declineContract } from "@zoonk/core/contracts/change-contract";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

const PATHS = { schools: "/schools", teams: "/teams" } as const;
const PRODUCTS = ["schools", "teams"] as const;
export type DeclinedProduct = (typeof PRODUCTS)[number];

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

  const product = z.enum(PRODUCTS).parse(formData.get("product"));
  const path = PATHS[product];
  revalidatePath(path, "layout");
  redirect(path);
}
