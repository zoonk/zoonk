export const examGraphEffect = {
  kind: "activeExamPlansMayChange",
  text: "Approving updates every active plan for this exam within minutes. Skills the correction removes leave those plans, except ones a learner added or asked for, and what learners already learned stays. Extra strategy skills it adds are offered, and other new skills join a plan only for a subject or topic it doesn't cover yet. Plans keep their own phases, weights and primary course. New plans get the whole correction.",
} as const;

export const languageGraphEffect = {
  kind: "existingPlanGraphsKept",
  text: "New plans use the corrected skill graph. Plans made before keep the copy they were made with.",
} as const;
