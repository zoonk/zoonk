const lessonKindLabelsByText: Partial<Record<string, string>> = {
  anytimeMock: "Mock exam",
  boss: "Boss",
  capsule: "Capsule review",
  conversation: "Practice call",
  examSpeaking: "Exam speaking task",
  extraPractice: "Extra practice",
  finalBoss: "Final boss",
  focusTest: "Focus test",
  fullReview: "Full review",
  levelTest: "Level test",
  library: "Library lesson",
  mapReview: "Mind map review",
  mistakePractice: "Mistake practice",
  patternDrill: "Pattern drill",
  placement: "Placement questions",
  placementMock: "Placement mock",
  practice: "Practice",
  pronunciationReview: "Pronunciation review",
  speakingMock: "Speaking mock",
  testOut: "Test-out",
  weeklyChallenge: "Weekly challenge",
};

/** The ledger stores kinds as text, so an unknown kind shows as stored. */
export function getAdminLessonKindLabel(kind: string): string {
  return lessonKindLabelsByText[kind] ?? kind;
}
