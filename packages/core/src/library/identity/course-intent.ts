import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { classifyCourseIntent } from "@zoonk/ai/tasks/courses/course-intent";

export async function isUnsafePrompt({
  goalId,
  prompt,
  serviceTier,
  userId,
}: {
  goalId?: string;
  prompt: string;
  serviceTier?: ServiceTier;
  userId: string;
}): Promise<boolean> {
  const intent = await classifyCourseIntent({
    analytics: { contentScope: "personal", distinctId: userId, ...(goalId && { goalId }) },
    prompt,
    ...(serviceTier && { serviceTier }),
  });

  return intent.data.intent === "unsafe";
}
