import Foundation

/// Mirrors main's `useCriterionGloss` and `useCriterionName`. An unknown key keeps its official name.
func speakingCriterionName(_ key: String, officialName: String?) -> String {
  switch key {
  case "accuracy":
    String(localized: "Accuracy", table: "Voice", comment: "A speaking criterion")
  case "coherence":
    String(localized: "Coherence", table: "Voice", comment: "A speaking criterion")
  case "discourse":
    String(localized: "Organizing what you say", table: "Voice", comment: "A speaking criterion")
  case "fluency":
    String(localized: "Fluency", table: "Voice", comment: "A speaking criterion")
  case "global", "holistic":
    String(localized: "Overall impression", table: "Voice", comment: "A speaking criterion")
  case "grammarVocabulary":
    String(localized: "Grammar and vocabulary", table: "Voice", comment: "A speaking criterion")
  case "interaction":
    String(localized: "Interaction", table: "Voice", comment: "A speaking criterion")
  case "interviewer":
    String(
      localized: "The examiner's overall rating", table: "Voice", comment: "A speaking criterion")
  case "language":
    String(localized: "Language", table: "Voice", comment: "A speaking criterion")
  case "languageUse":
    String(localized: "Use of language", table: "Voice", comment: "A speaking criterion")
  case "lexis":
    String(localized: "Vocabulary", table: "Voice", comment: "A speaking criterion")
  case "questions":
    String(localized: "Questions and answers", table: "Voice", comment: "A speaking criterion")
  case "range":
    String(localized: "Range of language", table: "Voice", comment: "A speaking criterion")
  case "taskCompletion":
    String(localized: "Doing the task", table: "Voice", comment: "A speaking criterion")
  case "delivery":
    String(localized: "Pace and pronunciation", table: "Voice", comment: "A speaking criterion")
  case "elaboration":
    String(localized: "Clear, developed answers", table: "Voice", comment: "A speaking criterion")
  case "fluencyCoherence":
    String(localized: "Fluency and coherence", table: "Voice", comment: "A speaking criterion")
  case "grammar":
    String(localized: "Grammar", table: "Voice", comment: "A speaking criterion")
  case "lexicalResource", "vocabulary":
    String(localized: "Vocabulary", table: "Voice", comment: "A speaking criterion")
  case "pronunciation":
    String(localized: "Pronunciation", table: "Voice", comment: "A speaking criterion")
  case "repetition":
    String(localized: "Repeating sentences", table: "Voice", comment: "A speaking criterion")
  default:
    officialName ?? key
  }
}

func speakingRatedOn(_ criteria: [String]) -> String {
  String(
    localized: "Rated on \(criteria.formatted(.list(type: .and))).", table: "Voice",
    comment: "The official criteria a speaking task is rated on")
}

/// Mirrors main's `useTaskActivity`. An unknown activity keeps the task's official name.
func speakingTaskActivity(_ activity: String, officialName: String) -> String {
  switch activity {
  case "argueView":
    String(
      localized: "Argue a point of view", table: "Voice", comment: "What a speaking exam task asks")
  case "collaborative":
    String(
      localized: "Work on a task together", table: "Voice",
      comment: "What a speaking exam task asks")
  case "conversation":
    String(
      localized: "Take part in a conversation", table: "Voice",
      comment: "What a speaking exam task asks")
  case "debate":
    String(localized: "Debate", table: "Voice", comment: "What a speaking exam task asks")
  case "describePhoto":
    String(localized: "Describe a photo", table: "Voice", comment: "What a speaking exam task asks")
  case "describePhotoAndTalk":
    String(
      localized: "Describe a photo and talk about it", table: "Voice",
      comment: "What a speaking exam task asks")
  case "discussion":
    String(localized: "Discuss a topic", table: "Voice", comment: "What a speaking exam task asks")
  case "exchangeInformation":
    String(
      localized: "Ask for and give information", table: "Voice",
      comment: "What a speaking exam task asks")
  case "headlines":
    String(
      localized: "Discuss news headlines", table: "Voice", comment: "What a speaking exam task asks"
    )
  case "imaginePhoto":
    String(
      localized: "Imagine the scene in a photo and talk about it", table: "Voice",
      comment: "What a speaking exam task asks")
  case "interview":
    String(
      localized: "Answer questions about yourself", table: "Voice",
      comment: "What a speaking exam task asks")
  case "interviewOnTalk":
    String(
      localized: "Answer questions on your talk", table: "Voice",
      comment: "What a speaking exam task asks")
  case "interviewOnTopic":
    String(
      localized: "Answer questions on a topic", table: "Voice",
      comment: "What a speaking exam task asks")
  case "introduceYourself":
    String(
      localized: "Introduce yourself", table: "Voice", comment: "What a speaking exam task asks")
  case "makeRequests":
    String(
      localized: "Make requests and respond to them", table: "Voice",
      comment: "What a speaking exam task asks")
  case "monologue":
    String(localized: "Talk on your own", table: "Voice", comment: "What a speaking exam task asks")
  case "monologueAndDiscussion":
    String(
      localized: "Talk on your own, then discuss", table: "Voice",
      comment: "What a speaking exam task asks")
  case "negotiate":
    String(
      localized: "Negotiate in a casual conversation", table: "Voice",
      comment: "What a speaking exam task asks")
  case "planTogether":
    String(
      localized: "Plan something together", table: "Voice",
      comment: "What a speaking exam task asks")
  case "pointOfView":
    String(
      localized: "Give your point of view", table: "Voice",
      comment: "What a speaking exam task asks")
  case "presentDocument":
    String(
      localized: "Present a document", table: "Voice", comment: "What a speaking exam task asks")
  case "presentTopic":
    String(localized: "Present a topic", table: "Voice", comment: "What a speaking exam task asks")
  case "questionsAboutYou":
    String(
      localized: "Ask and answer questions about yourselves", table: "Voice",
      comment: "What a speaking exam task asks")
  case "rolePlay":
    String(
      localized: "Act out a situation", table: "Voice", comment: "What a speaking exam task asks")
  case "shortPresentation":
    String(
      localized: "Give a short presentation", table: "Voice",
      comment: "What a speaking exam task asks")
  case "surveyOpinion":
    String(
      localized: "Give your view on survey results", table: "Voice",
      comment: "What a speaking exam task asks")
  case "talk":
    String(localized: "Give a talk", table: "Voice", comment: "What a speaking exam task asks")
  case "talkAboutTopic":
    String(
      localized: "Talk about a topic", table: "Voice", comment: "What a speaking exam task asks")
  case "talkAboutYourself":
    String(
      localized: "Talk about yourself", table: "Voice", comment: "What a speaking exam task asks")
  case "talkWithExaminer":
    String(
      localized: "Talk with the examiner", table: "Voice", comment: "What a speaking exam task asks"
    )
  case "weighProposals":
    String(
      localized: "Weigh up proposals and discuss them", table: "Voice",
      comment: "What a speaking exam task asks")
  default:
    officialName
  }
}
