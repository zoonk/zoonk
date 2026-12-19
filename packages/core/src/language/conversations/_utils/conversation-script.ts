import { type LearnerText } from "../../reading-script/_utils/in-reader-script";

/** What the learner said in a call: their turns, and the phrases its feedback quotes back. */
export const conversationLearnerText: LearnerText = (key, holder) =>
  key === "said" ||
  key === "strength" ||
  key === "heard" ||
  (key === "text" && holder.speaker === "learner");
