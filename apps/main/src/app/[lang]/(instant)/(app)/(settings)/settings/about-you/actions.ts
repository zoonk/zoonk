"use server";

import { logRefusedInput } from "@/lib/refused-input";
import { answerProfileQuestion } from "@zoonk/core/profile/questions/answer-profile-question";
import { profileAnswerInputSchema } from "@zoonk/core/profile/questions/profile-question-contract";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";

export async function answerProfileQuestionAction(
  input: unknown,
  language: string,
): Promise<boolean> {
  const parsed = profileAnswerInputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("answerProfileQuestionAction", parsed.error);
    return false;
  }

  const result = await answerProfileQuestion({
    input: parsed.data,
    locale: getSupportedLocaleFromLanguage(language),
  });

  return result.status === "saved";
}
