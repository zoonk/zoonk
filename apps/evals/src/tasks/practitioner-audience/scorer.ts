import { createBooleanScorer } from "@/lib/evaluation-routes";

export type PractitionerAudienceExpected = { practitioner: boolean };

export const scorePractitionerAudience = createBooleanScorer({
  field: "practitioner",
  labels: { no: "general lessons", yes: "practitioner lessons" },
  missedScore: { no: 0, yes: 0 },
});
