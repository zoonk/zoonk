import { type z } from "zod";
import { type BrandRefusal, getBrandActor } from "../../_utils/brand-actor";

/** What someone of a company's team asks for one of its courses, once they may and it can be read. */
export async function readCoursePress<Input>({
  asked,
  input,
  schema,
}: {
  asked?: string;
  input: unknown;
  schema: z.ZodType<Input>;
}): Promise<
  | BrandRefusal
  | { status: "invalid" }
  | { press: Input & { organizationId: string }; status: "ready" }
> {
  const actor = await getBrandActor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { data } = schema.safeParse(input);

  return data
    ? { press: { ...data, organizationId: actor.organizationId }, status: "ready" }
    : { status: "invalid" };
}
