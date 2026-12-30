import { type z } from "zod";
import { type BrandRefusal, getBrandEditor } from "./brand-actor";

/** What someone on a paying company's team asked our AI for, once it's something we can read. */
export async function readTeamAsk<Ask>({
  ask,
  organizationId,
  schema,
}: {
  ask: unknown;
  organizationId?: string;
  schema: z.ZodType<Ask>;
}): Promise<
  | BrandRefusal
  | { asked: Ask; organizationId: string; status: "ready"; userId: string }
  | { status: "invalid" | "subscriptionNeeded" }
> {
  const editor = await getBrandEditor({ organizationId, role: "member" });

  if (editor.status !== "ready") {
    return editor;
  }

  const parsed = schema.safeParse(ask);

  return parsed.success
    ? {
        asked: parsed.data,
        organizationId: editor.organizationId,
        status: "ready",
        userId: editor.userId,
      }
    : { status: "invalid" };
}
