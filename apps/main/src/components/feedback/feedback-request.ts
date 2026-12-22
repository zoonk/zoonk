import { type FeedbackMessageInput } from "@zoonk/core/feedback/contract";
import { postFromBrowser } from "@zoonk/learner-web/lib/api/browser-api";

export async function sendFeedbackRequest(payload: FeedbackMessageInput): Promise<boolean> {
  const response = await postFromBrowser({ body: payload, path: "/v1/feedback" });
  return Boolean(response?.ok);
}
