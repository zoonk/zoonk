import { type TeamsProof } from "@zoonk/db";
import { signatureSchema } from "../../work/work-facts";

/** The photo a record stands on: somebody's certificate from elsewhere, or the sheet they signed by hand. */
export function getProofFile({ fileUrl, signature }: Pick<TeamsProof, "fileUrl" | "signature">) {
  return fileUrl ?? signatureSchema.safeParse(signature).data?.sheet?.fileUrl ?? null;
}
