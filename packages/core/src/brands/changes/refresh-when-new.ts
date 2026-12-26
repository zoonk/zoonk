import "server-only";
import { showChange } from "../../cache/show-change";
import { type PublishAnswer } from "./publish-answer";

/**
 * The page a change shows on is read again in the answer that says it's live, or that someone else
 * changed it first.
 */
export function refreshWhenNew(answer: PublishAnswer): PublishAnswer {
  if (answer.status === "published" || answer.status === "changed") {
    showChange();
  }

  return answer;
}
