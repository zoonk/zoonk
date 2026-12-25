/** The stored conditions of a full practice sitting scored on right answers alone, to spread beside its `sections`. */
export const MOCK_CONDITIONS = {
  day: null,
  examQuestions: null,
  fullLength: true,
  partialCredit: "allOrNothing" as const,
  purpose: "practice" as const,
  reused: 0,
  scoring: "raw" as const,
  shape: null,
  startTime: null,
  timeZone: null,
  timedOutSections: [],
  wrongPenalty: 0,
};
