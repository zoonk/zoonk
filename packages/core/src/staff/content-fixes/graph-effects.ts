export const examGraphEffect = {
  kind: "activeExamPlansMayChange",
  text: "Active plans for this exam can gain optional strategy skills or fill gaps in subjects and topics during the daily exam check. The check can also update which subjects and topics existing skills count toward or mark skills as part of the written exam. New plans get the full correction, including skill removals and changes to phases, weights, or the primary course.",
} as const;

export const languageGraphEffect = {
  kind: "existingPlanGraphsKept",
  text: "New plans use the corrected skill graph. Plans made before keep the copy they were made with.",
} as const;
