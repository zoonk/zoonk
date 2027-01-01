import { type z } from "zod";
import { getCompanyEditor } from "../../companies/get-company-editor";
import { type BrandRefusal } from "./brand-actor";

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
  const editor = await getCompanyEditor({ needsPlan: true, organizationId, role: "member" });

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
