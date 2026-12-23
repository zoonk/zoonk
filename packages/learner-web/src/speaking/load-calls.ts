"use server";

import { listCalls } from "@zoonk/core/language/conversations/list-calls";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const inputSchema = z.object({ cursor: uuidSchema(), goalId: uuidSchema() });

export async function loadCalls(input: Unchecked<{ goalId: string; cursor: string }>) {
  const parsed = inputSchema.safeParse(input);

  if (!parsed.success) {
    return null;
  }

  const result = await listCalls(parsed.data);
  return result.status === "ready" ? result.history : null;
}
