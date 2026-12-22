import "server-only";
import { classifyUnsafePrompt } from "@zoonk/ai/tasks/identity/unsafe-prompt";

export async function isUnsafePrompt({
  goalId,
  prompt,
  userId,
}: {
  goalId?: string;
  prompt: string;
  userId: string;
}): Promise<boolean> {
  const { unsafe } = await classifyUnsafePrompt({
    analytics: { contentScope: "personal", distinctId: userId, ...(goalId && { goalId }) },
    prompt,
  });

  return unsafe;
}
