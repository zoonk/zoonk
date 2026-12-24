import "server-only";
import { type FamilyCodeAnswer, passFamilyCode } from "@zoonk/core/schools/families/family-code";
import { z } from "zod";
import { keepSession } from "./keep-session";

const MAX_LINK = 120;

const codeSchema = z.strictObject({
  code: z.string().regex(/^\d{6}$/u),
  joinsAccount: z.boolean(),
  link: z.string().max(MAX_LINK),
});
export type SentFamilyCode = z.input<typeof codeSchema>;

export async function enterFamily(
  sent: unknown,
): Promise<Exclude<FamilyCodeAnswer, { status: "ready" }> | { status: "ready" }> {
  const parsed = codeSchema.safeParse(sent);

  if (!parsed.success) {
    return { status: "wrong" };
  }

  const answer = await passFamilyCode(parsed.data);

  if (answer.status !== "ready") {
    return answer;
  }

  await keepSession(answer);
  return { status: "ready" };
}
