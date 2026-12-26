import Foundation

/// A live check's result and a saved answer's restored one share these fields, so both read into
/// the player's result the same way.
protocol CheckResultPayload {
  var checkedActivity: Components.Schemas.ActivityExpected? { get }
  var activityReadings: Components.Schemas.ActivityReadings? { get }
  var checked: Bool { get }
  var correctAnswer: String? { get }
  var feedback: String? { get }
  var isCorrect: Bool { get }
  var savedMistake: Bool { get }
  var score: Double? { get }
  var spelling: String? { get }
  var waitsForTeacher: Bool? { get }
  var resultCorrections: [LessonStepResult.Correction] { get }
  var resultKeyPoints: [LessonStepResult.KeyPoint]? { get }
}

extension Components.Schemas.LessonStepCheckResult: CheckResultPayload {
  var checkedActivity: Components.Schemas.ActivityExpected? { expected?.value1 }
  var activityReadings: Components.Schemas.ActivityReadings? { readings?.value1 }
  var resultCorrections: [LessonStepResult.Correction] {
    corrections.map { .init(wrong: $0.wrong, right: $0.right) }
  }

  var resultKeyPoints: [LessonStepResult.KeyPoint]? {
    keyPoints?.map { .init(text: $0.text, met: $0.met) }
  }
}

extension Components.Schemas.LessonRunAnswerResult: CheckResultPayload {
  var checkedActivity: Components.Schemas.ActivityExpected? { expected?.value1 }
  var activityReadings: Components.Schemas.ActivityReadings? { readings?.value1 }
  var resultCorrections: [LessonStepResult.Correction] {
    corrections.map { .init(wrong: $0.wrong, right: $0.right) }
  }

  var resultKeyPoints: [LessonStepResult.KeyPoint]? {
    keyPoints?.map { .init(text: $0.text, met: $0.met) }
  }
}

extension LessonStepResult {
  init(_ payload: some CheckResultPayload, answerText: String? = nil) {
    self.init(
      isCorrect: payload.isCorrect, answerText: answerText, correctAnswer: payload.correctAnswer,
      feedback: payload.feedback)
    if case .ActivityExpectedInteraction(let result) = payload.checkedActivity,
      case .ActivityExpectedAssignment(let assignment) = result.answer
    {
      expectedPairs = assignment.pairs.additionalProperties
      reasons = result.reasons?.additionalProperties
    }
    if case .SetupReadings(let result) = payload.activityReadings {
      setupReadings = try? JSONValue(encoding: result)
    }
    if case .SceneReadings(let result) = payload.activityReadings {
      sceneOutcomes = try? JSONValue(encoding: result.outcomes)
    }
    if case .SketchReadings(let drawing) = payload.activityReadings,
      let value = try? JSONValue(encoding: drawing)
    {
      sketch = ActivityAnswer(value: value)
    }
    if case .ActivityReadingsSpeak(let result) = payload.activityReadings {
      self.answerText = result.transcript
      if let note = result.feedback, let kind = PracticeFeedback.Kind(rawValue: note.kind.rawValue)
      {
        practiceFeedback = .init(kind: kind, quote: note.quote, explanation: note.explanation)
      }
    }
    if case .ActivityReadingsShortWriting(let result) = payload.activityReadings,
      let note = result.feedback, let kind = PracticeFeedback.Kind(rawValue: note.kind.rawValue)
    {
      practiceFeedback = .init(kind: kind, quote: note.quote, explanation: note.explanation)
    }
    checked = payload.checked
    waitsForTeacher = payload.waitsForTeacher == true
    corrections = payload.resultCorrections
    keyPoints = payload.resultKeyPoints
    score = payload.score
    spelling = payload.spelling
    savedMistake = payload.savedMistake
  }
}
