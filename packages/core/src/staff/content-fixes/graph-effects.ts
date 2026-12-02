export const examGraphEffect = {
  kind: "activeExamPlansMayChange",
  text: "New plans get the full correction, including skill removals and changes to phases, weights, or the primary course. During the daily exam check, active plans for this exam may gain optional strategy skills or skills for missing subjects and topics. The check can also update which subjects and topics existing skills count toward or mark skills as part of the written exam.",
} as const;

export const languageGraphEffect = {
  kind: "existingPlanGraphsKept",
  text: "New plans use the corrected skill graph. Plans made before keep the copy they were made with.",
} as const;
