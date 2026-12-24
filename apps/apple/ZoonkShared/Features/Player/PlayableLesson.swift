import Foundation

struct PlayableLesson: Hashable, Sendable {
  let id: String
  let title: String
  let language: String
  let targetLanguage: String?
  let chapterTitle: String?
  var chapterID: String?
  let steps: [LessonStep]
  let summary: LessonSummary?
  let tutorSuggestions: [Components.Schemas.LessonTutorSuggestion]
  var guestRuns: [String: String] = [:]
  var resume: [LessonRunAnswer] = []
  var place: LessonPlace?
  var saved: Bool? = nil
  /// Nil for a lesson whose language is written one way.
  var scripts: ReadingScripts? = nil
  /// The learner's goal asks one narrow question and this lesson settles part of it, so its tutor
  /// also offers to say why they're studying it.
  var tutorAsksWhy = false
  var appliedFigures: [Components.Schemas.AppliedFigure] = []
  var pendingChangeId: String? = nil
  var deferredPractice: DeferredPractice?

  /// A practice left open on a completed lesson. Its run accepts only that practice.
  struct DeferredPractice: Hashable, Sendable {
    let runId: String
    let stepId: String
  }
}

extension LessonRunAnswer {
  init(_ answer: Components.Schemas.LibraryLessonRunAnswer) {
    var result = LessonStepResult(answer.result, answerText: answer.result.answerText)

    if answer.result.disputed == true {
      result.countNeitherWay()
    }

    self.init(
      stepId: answer.stepId, answeredAt: answer.answeredAt,
      answer: answer.answer?.value1 == .unsupported ? nil : answer.answer?.value1, result: result,
      isCorrect: answer.isCorrect, counted: answer.counted)
  }
}

struct LessonOutline: Hashable, Sendable {
  let id: String
  let title: String
  let description: String
}

enum LessonLoad: Hashable, Sendable {
  case ready(PlayableLesson)
  case notGenerated(LessonOutline)
  /// A visitor: the screens load only with a session, a guest's included.
  case sessionRequired(LessonOutline)
}

extension LessonLoad {
  func applying(_ answer: Components.Schemas.TeachingChangeDecision, to stepId: String) -> Self {
    guard case .ready(var lesson) = self else { return self }
    let id = answer.change.id
    lesson.appliedFigures.removeAll { $0.changeId == id }
    if lesson.pendingChangeId == id { lesson.pendingChangeId = nil }
    if answer.change.status == .applied {
      lesson.appliedFigures.removeAll { $0.stepId != stepId }
      lesson.pendingChangeId = id
    }
    if answer.change.status == .applied, let content = answer.figure?.value1.content?.value1 {
      lesson.appliedFigures.insert(.init(changeId: id, content: content, stepId: stepId), at: 0)
    }
    return .ready(lesson)
  }
}

extension PlayableLesson {
  var openingMap: LessonSummary? {
    guard let summary,
      summary.ideas.allSatisfy({
        !($0.about ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
      })
    else { return nil }

    return summary
  }
}
