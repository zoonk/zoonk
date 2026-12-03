export const examGraphEffect = {
  kind: "activeExamPlansMayChange",
  text: "Rebuilding an active exam plan can update lesson estimates for shared skills and add skills for a chosen exam option the plan doesn't cover yet. Daily checks and newly read notices can offer extra strategy skills, fill gaps in subjects and topics, and update what skills count toward, including the written exam. New plans get the full correction, including skill removals and changes to phases, weights, or the primary course.",
} as const;

export const languageGraphEffect = {
  kind: "existingPlanGraphsKept",
  text: "New plans use the corrected skill graph. Plans made before keep the copy they were made with.",
} as const;
