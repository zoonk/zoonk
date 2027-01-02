import "server-only";
import { passFamilyCode } from "@zoonk/core/schools/families/family-code";
import { passFamilyDoor } from "@zoonk/core/schools/families/family-door";
import { type FamilyCodeAnswer } from "@zoonk/core/schools/families/open-family-page";
import { familyCodeSchema } from "@zoonk/core/schools/families/sign-in-tasks";
import { type z } from "zod";
import { keepSession } from "./keep-session";

export type SentFamilyCode = z.input<typeof familyCodeSchema>;

export async function enterFamily(
  sent: unknown,
): Promise<Exclude<FamilyCodeAnswer, { status: "ready" }> | { status: "ready" }> {
  const parsed = familyCodeSchema.safeParse(sent);

  if (!parsed.success) {
    return { status: "wrong" };
  }

  const { data } = parsed;
  const answer = await ("link" in data ? passFamilyCode(data) : passFamilyDoor(data));

  if (answer.status !== "ready") {
    return answer;
  }

  await keepSession(answer);
  return { status: "ready" };
}
