"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { storeContractFile } from "@zoonk/core/contracts/contract-file";
import { type AttachedFile } from "../contract-file-field";

const PROBLEMS = {
  forbidden: "Only platform admins can add a file.",
  tooLarge: "That file is over 4 MB.",
  unauthorized: "Only platform admins can add a file.",
  wrongKind: "Pick a PDF or a photo.",
} as const;

export async function storeContractFileAction(
  formData: FormData,
): Promise<{ error: string | null; file: AttachedFile | null }> {
  await assertAdmin();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return { error: PROBLEMS.wrongKind, file: null };
  }

  const result = await storeContractFile(file);

  return result.status === "stored"
    ? { error: null, file: { fileName: result.fileName, fileUrl: result.fileUrl } }
    : { error: PROBLEMS[result.status], file: null };
}
