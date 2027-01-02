import "server-only";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { type z } from "zod";

/** Reads the body by the capability's own shape. What doesn't fit gets `refused`, which no retry changes. */
export function studentRoute<Input extends z.ZodType, Refused>({
  input,
  name,
  refused,
  respond,
}: {
  input: Input;
  name: string;
  refused: Refused;
  respond: (sent: z.output<Input>) => Promise<unknown>;
}) {
  return appPostRoute(name, async (request) => {
    const sent = input.safeParse(await readJsonBody(request));

    if (!sent.success) {
      await logRefusedInput(name, sent.error);
      return refused;
    }

    return respond(sent.data);
  });
}
