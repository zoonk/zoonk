import "server-only";
import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { type SchoolAnswer } from "@zoonk/core/schools/access/school-answer";
import { isUuid } from "@zoonk/utils/uuid";

type Capability = Parameters<typeof changeSchool>[0];

/** What a form hears back: the change's own answer, or a reason it has words for. */
export type ChangeAnswer<Data> = SchoolAnswer<Data> | { message: string; status: "invalid" };

/**
 * Checks what a browser sent against the capability's own shape, then makes the change. Everything it names
 * comes from the form that was drawn, never from the school open now. A `key` is the press's own (`useSentKey`).
 */
export async function runChange<Change extends Capability>(
  capability: Change,
  sent: unknown,
  key?: unknown,
): Promise<ChangeAnswer<Change["output"]["_output"]>> {
  const parsed = capability.input.safeParse(sent);

  if (!parsed.success) {
    return { message: parsed.error.message, status: "invalid" };
  }

  return changeSchool(
    capability,
    parsed.data,
    typeof key === "string" && isUuid(key) ? { key } : undefined,
  );
}
