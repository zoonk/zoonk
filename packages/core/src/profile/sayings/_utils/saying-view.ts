import { type LearnerSaying } from "@zoonk/db";
import { type SayingView } from "../saying-contract";

export function toSayingView(saying: LearnerSaying): SayingView {
  return {
    createdAt: saying.createdAt.toISOString(),
    goalId: saying.goalId,
    id: saying.id,
    source: saying.source,
    text: saying.text,
  };
}
