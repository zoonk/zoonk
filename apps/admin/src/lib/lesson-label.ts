const lessonKindLabelsByText: Partial<Record<string, string>> = {
  anytimeMock: "Mock exam",
  boss: "Trickster fight",
  capsule: "Capsule review",
  conversation: "Practice call",
  examSpeaking: "Exam speaking task",
  extraPractice: "Extra practice",
  finalBoss: "Last stage's Trickster fight",
  focusTest: "Focus test",
  fullReview: "Full review",
  levelTest: "Level test",
  library: "Library lesson",
  mapReview: "Mind map review",
  mistakePractice: "Mistake practice",
  patternDrill: "Pattern drill",
  placement: "Placement questions",
  practice: "Practice",
  pronunciationReview: "Pronunciation review",
  speakingMock: "Speaking mock",
  testOut: "Test-out",
  weeklyChallenge: "Mock exam",
};

/** The ledger stores kinds as text, so an unknown kind shows as stored. */
export function getAdminLessonKindLabel(kind: string): string {
  return lessonKindLabelsByText[kind] ?? kind;
}
