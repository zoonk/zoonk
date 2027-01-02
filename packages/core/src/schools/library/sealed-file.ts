import "server-only";
import { logWarning } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { seal, unseal } from "../access/seal";

const sealedSchema = z.strictObject({
  classSubjectId: uuidSchema(),
  gradeKey: z.string(),
  title: z.string(),
  topics: z.array(
    z.strictObject({
      canDo: z.string(),
      itemId: uuidSchema().nullable(),
      kind: z.enum(["item", "own", "ready", "topic"]),
      name: z.string(),
      title: z.string(),
    }),
  ),
});

export type SealedFile = z.output<typeof sealedSchema>;

export function sealFile(file: SealedFile): string {
  return seal(JSON.stringify(sealedSchema.parse(file)));
}

/** Null for anything we didn't seal. */
export function openFile(sealed: string): SealedFile | null {
  try {
    return sealedSchema.parse(JSON.parse(unseal(sealed)));
  } catch (error) {
    logWarning("Somebody sent a file's topics we never sealed:", error);
    return null;
  }
}
