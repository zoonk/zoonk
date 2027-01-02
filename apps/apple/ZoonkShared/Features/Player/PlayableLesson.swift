import Foundation

struct PlayableLesson: Hashable, Sendable {
  let id: String
  let title: String
  let language: String
  let targetLanguage: String?
  let chapterTitle: String?
  var chapterID: String?
  let steps: [LessonStep]
  /// Screens of lessons the learner finished, played before this one's first: they bring back the
  /// words due on the day it was read.
  var openers: [LessonStep] = []
  /// The learner's day it was read on.
  var readOn: String? = nil
  var drawing: LessonDrawing? = nil
  /// By the name its screens give them, where there's no drawing to keep them. Nil while one isn't
  /// drawn.
  var icons: [String: LessonIcon?]? = nil
  let summary: LessonSummary?
  var tutorSuggestions: [Components.Schemas.LessonTutorSuggestion] = []
  var guestRuns: [String: String] = [:]
  /// Guests whose progress moved to the learner.
  var guestIds: [String] = []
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

/// A lesson as either API sends it.
protocol SentLesson {
  var id: String { get }
  var title: String { get }
  var language: String { get }
  var targetLanguage: String? { get }
  var steps: [LessonStep] { get }
  var appliedFigures: [Components.Schemas.AppliedFigure]? { get }
}

extension PlayableLesson {
  init(
    _ sent: some SentLesson, chapter: (id: String, title: String)?, drawing: LessonDrawing?,
    icons: [String: Components.Schemas.LessonIcon?]?, summary: LessonSummary?
  ) {
    self.init(
      id: sent.id, title: sent.title, language: sent.language,
      targetLanguage: sent.targetLanguage, chapterTitle: chapter?.title, chapterID: chapter?.id,
      steps: sent.steps, drawing: drawing, icons: icons?.lessonIcons, summary: summary,
      appliedFigures: sent.appliedFigures ?? [])
  }
}

extension [String: Components.Schemas.LessonIcon?] {
  var lessonIcons: [String: LessonIcon?] {
    mapValues { $0.map { LessonIcon(url: $0.url, smallUrl: $0.smallUrl) } }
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
