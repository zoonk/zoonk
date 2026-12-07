import { readJsonBody } from "@/lib/http/app-post-route";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const pathSchema = z.object({ blockId: uuidSchema(), sessionId: uuidSchema() });

export async function readStudyAnswer<Input>({
  params,
  request,
  schema,
}: {
  params: { blockId: string; sessionId: string };
  request: Request;
  schema: z.ZodType<Input>;
}): Promise<Input | null> {
  const input = schema.safeParse(await readJsonBody(request));
  return input.success && pathSchema.safeParse(params).success ? input.data : null;
}
