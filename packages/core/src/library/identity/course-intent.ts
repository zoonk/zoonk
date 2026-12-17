import "server-only";
import { classifyCourseIntent } from "@zoonk/ai/tasks/courses/course-intent";

export async function isUnsafePrompt({
  goalId,
  prompt,
  userId,
}: {
  goalId?: string;
  prompt: string;
  userId: string;
}): Promise<boolean> {
  const intent = await classifyCourseIntent({
    analytics: { contentScope: "personal", distinctId: userId, ...(goalId && { goalId }) },
    prompt,
  });

  return intent.data.intent === "unsafe";
}
