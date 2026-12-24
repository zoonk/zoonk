import "server-only";
import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { type SchoolAnswer } from "@zoonk/core/schools/access/school-answer";

type Capability = Parameters<typeof changeSchool>[0];

/** What a form hears back: the change's own answer, or a reason it has words for. */
export type ChangeAnswer<Data> = SchoolAnswer<Data> | { message: string; status: "invalid" };

/**
 * Checks what a browser sent against the capability's own shape, then makes the change. Everything it names
 * comes from the form that was drawn, never from the school open now.
 */
export async function runChange<Change extends Capability>(
  capability: Change,
  sent: unknown,
): Promise<ChangeAnswer<Change["output"]["_output"]>> {
  const parsed = capability.input.safeParse(sent);

  return parsed.success
    ? changeSchool(capability, parsed.data)
    : { message: parsed.error.message, status: "invalid" };
}
