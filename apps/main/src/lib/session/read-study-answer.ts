import { readJsonBody } from "@/lib/http/app-post-route";
import { logRefusedInput } from "@/lib/refused-input";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const pathSchema = z.object({ blockId: uuidSchema(), sessionId: uuidSchema() });

export async function readStudyAnswer<Input>({
  params,
  request,
  route,
  schema,
}: {
  params: { blockId: string; sessionId: string };
  request: Request;
  route: string;
  schema: z.ZodType<Input>;
}): Promise<Input | null> {
  const input = schema.safeParse(await readJsonBody(request));

  if (!input.success || !pathSchema.safeParse(params).success) {
    await logRefusedInput(route, input.error);
    return null;
  }

  return input.data;
}
