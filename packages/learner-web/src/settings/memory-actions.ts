"use server";

import { deleteMemoryFact } from "@zoonk/core/memory/delete-memory-fact";
import {
  type MemoryChange,
  type MemoryChangeReference,
  memoryFactUpdateSchema,
  memorySettingsUpdateSchema,
  memoryUndoInputSchema,
} from "@zoonk/core/memory/memory-contract";
import { undoMemoryChanges } from "@zoonk/core/memory/undo-memory-changes";
import { updateMemoryFact } from "@zoonk/core/memory/update-memory-fact";
import { updateMemorySettings } from "@zoonk/core/memory/update-memory-settings";
import { type MemoryUndoOutcome } from "@zoonk/learn/memory/memory-updated";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { logRefusedInput } from "../lib/refused-input";

const factSchema = z.object({
  factId: uuidSchema(),
  statement: memoryFactUpdateSchema.shape.statement.unwrap(),
});

export async function setMemoryEnabledAction(enabled: Unchecked<boolean>): Promise<boolean> {
  const parsed = memorySettingsUpdateSchema.safeParse({ enabled });

  if (!parsed.success) {
    await logRefusedInput("setMemoryEnabledAction", parsed.error);
    return false;
  }

  const result = await updateMemorySettings(parsed.data);
  return result.status === "updated";
}

export async function updateMemoryFactAction(
  input: Unchecked<{ factId: string; statement: string }>,
): Promise<boolean> {
  const parsed = factSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("updateMemoryFactAction", parsed.error);
    return false;
  }

  const { factId, statement } = parsed.data;
  const result = await updateMemoryFact({ factId, input: { statement } });
  return result.status === "updated";
}

export async function deleteMemoryFactAction(
  factId: Unchecked<string>,
): Promise<MemoryChange | null> {
  if (!isUuid(factId)) {
    return null;
  }

  const result = await deleteMemoryFact(factId);
  return result.status === "deleted" ? result.change : null;
}

export async function undoMemoryChangesAction(
  changes: Unchecked<MemoryChangeReference[]>,
): Promise<MemoryUndoOutcome> {
  const parsed = memoryUndoInputSchema.safeParse({ changes });

  if (!parsed.success) {
    await logRefusedInput("undoMemoryChangesAction", parsed.error);
    return "failed";
  }

  const { status } = await undoMemoryChanges(parsed.data);
  return status === "unauthorized" ? "failed" : status;
}
