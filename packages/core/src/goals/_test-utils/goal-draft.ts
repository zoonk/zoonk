import { type GoalDraft } from "../goal-contract";

export function goalDraft(attrs: Partial<GoalDraft> = {}): GoalDraft {
  return {
    kind: "learn",
    language: "en",
    prompt: "Understand physics",
    title: "Understand physics",
    ...attrs,
  };
}
