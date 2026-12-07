import Foundation

/// Mirrors main's `useCriterionGloss` and `useCriterionName`. An unknown key keeps its official name.
func speakingCriterionName(_ key: String, officialName: String?) -> String {
  switch key {
  case "accuracy":
    String(localized: "Accuracy", table: "Voice")
  case "coherence":
    String(localized: "Coherence", table: "Voice")
  case "discourse":
    String(localized: "Organizing what you say", table: "Voice")
  case "fluency":
    String(localized: "Fluency", table: "Voice")
  case "global", "holistic":
    String(localized: "Overall impression", table: "Voice")
  case "grammarVocabulary":
    String(localized: "Grammar and vocabulary", table: "Voice")
  case "interaction":
    String(localized: "Interaction", table: "Voice")
  case "interviewer":
    String(
      localized: "The examiner's overall rating", table: "Voice")
  case "language":
    String(
      localized: "Language", table: "Voice", comment: "[speaking-criterion] A speaking criterion")
  case "languageUse":
    String(localized: "Use of language", table: "Voice")
  case "lexis":
    String(localized: "Vocabulary", table: "Voice")
  case "questions":
    String(localized: "Questions and answers", table: "Voice")
  case "range":
    String(localized: "Range of language", table: "Voice")
  case "taskCompletion":
    String(localized: "Doing the task", table: "Voice")
  case "delivery":
    String(localized: "Pace and pronunciation", table: "Voice")
  case "elaboration":
    String(localized: "Clear, developed answers", table: "Voice")
  case "fluencyCoherence":
    String(localized: "Fluency and coherence", table: "Voice")
  case "grammar":
    String(localized: "Grammar", table: "Voice")
  case "lexicalResource", "vocabulary":
    String(localized: "Vocabulary", table: "Voice")
  case "pronunciation":
    String(localized: "Pronunciation", table: "Voice")
  case "repetition":
    String(localized: "Repeating sentences", table: "Voice")
  default:
    officialName ?? key
  }
}

func speakingRatedOn(_ criteria: [String]) -> String {
  String(
    localized: "Rated on \(criteria.formatted(.list(type: .and))).", table: "Voice")
}
