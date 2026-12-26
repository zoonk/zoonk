"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { refuseJoin } from "@zoonk/core/schools/staff/refuse-join";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";

export async function refuseJoinAction(formData: FormData): Promise<{ error: string | null }> {
  await assertAdmin();

  const { status } = await refuseJoin({
    schoolId: parseFormField(formData, "schoolId") ?? "",
    userId: parseFormField(formData, "userId") ?? "",
  });

  if (status === "forbidden" || status === "unauthorized") {
    return { error: "Only platform admins can answer this." };
  }

  revalidatePath("/schools", "layout");
  return { error: status === "done" ? null : "Somebody already answered, or someone else asked." };
}
