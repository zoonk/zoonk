import { type TeamsProof } from "@zoonk/db";
import { signatureSchema } from "../../work/work-facts";

export function getProofFile({ fileUrl, signature }: Pick<TeamsProof, "fileUrl" | "signature">) {
  return fileUrl ?? signatureSchema.safeParse(signature).data?.sheet?.fileUrl ?? null;
}
