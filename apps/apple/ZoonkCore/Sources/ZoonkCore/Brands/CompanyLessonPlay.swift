import Foundation
import Observation

/// One visit to a company's lesson. It plays on the device alone: no run, no saved answer and
/// nothing to come back to.
@MainActor
@Observable
public final class CompanyLessonPlay {
  /// What a screen asks before it says: which one, or where each case goes.
  private enum Question {
    case guess(HookContent)
    case sort(ActivityStepContent, CategorizeFields)
  }

  public let lesson: CompanyLesson
  public private(set) var index = 0
  private var answers: [String: LessonAnswer] = [:]
  private var results: [String: LessonStepResult] = [:]

  @ObservationIgnored private var works: [String: ActivityWork] = [:]
  @ObservationIgnored private let visit: CompanyLessonVisit
  @ObservationIgnored private let finished: FinishedCompanyLessons

  public init(
    lesson: CompanyLesson, finished: FinishedCompanyLessons, visit: CompanyLessonVisit
  ) {
    self.lesson = lesson
    self.finished = finished
    self.visit = visit
    reach()
  }

  /// Its screens, then a last one that says it's done. A lesson by itself can end on the way into the
  /// product instead.
  public var screenCount: Int {
    lesson.steps.count + (closingAction == nil || lesson.course.isCourse ? 1 : 0)
  }
  public var isAtEnd: Bool { index == screenCount - 1 }
  public var canGoBack: Bool { index > 0 }

  /// Nil on the screen that says it's done.
  public var step: LessonStep? { step(at: index) }

  public func step(at index: Int) -> LessonStep? {
    lesson.steps.indices.contains(index) ? lesson.steps[index] : nil
  }

  public func answer(on step: LessonStep) -> LessonAnswer? { answers[step.id] }
  public func result(of step: LessonStep) -> LessonStepResult? { results[step.id] }

  public func pick(on step: LessonStep) -> String? {
    if case .hookGuess(let optionID) = answers[step.id] { optionID } else { nil }
  }

  /// The cards someone sorts, kept while they look at another screen.
  public func work(on step: LessonStep) -> ActivityWork {
    if let work = works[step.id] { return work }
    let work = ActivityWork()
    works[step.id] = work
    return work
  }

  public func sorts(on step: LessonStep) -> Bool {
    if case .sort = question(on: step) { true } else { false }
  }

  /// The screen waits for an answer it hasn't checked.
  public var asks: Bool {
    step.map { question(on: $0) != nil && results[$0.id] == nil } ?? false
  }

  /// A guess can be left out, and every case has to be somewhere.
  public var canCheck: Bool {
    step.map { !sorts(on: $0) || answers[$0.id] != nil } ?? false
  }

  public func answer(_ answer: LessonAnswer?, on step: LessonStep) {
    guard results[step.id] == nil, answers[step.id] != answer else { return }
    visit.open()
    answers[step.id] = answer
  }

  /// Here, on the device: nothing counts it, keeps it or asks it again.
  public func check() {
    guard let step, results[step.id] == nil, canCheck, let question = question(on: step) else {
      return
    }
    visit.open()

    switch question {
    case .guess(let hook):
      let grade = pick(on: step).flatMap { LessonGrading.gradeHook(hook, optionId: $0) }
      results[step.id] = (grade ?? LessonGrading.revealHook(hook)).map { LessonStepResult($0) }
    case .sort(let content, let fields):
      guard case .activity(let answer) = answers[step.id] else { return }
      let expected = Dictionary(
        fields.items.map { ($0.id, $0.groupId) }, uniquingKeysWith: { first, _ in first })
      var result = LessonStepResult(
        isCorrect: answer.pairs == expected, answerText: nil, correctAnswer: nil,
        feedback: content.check.explanation)
      result.expectedPairs = expected
      result.isGuess = true
      results[step.id] = result
    }
  }

  public func goOn() { show(index + 1) }
  public func goBack() { show(index - 1) }

  public func show(_ next: Int) {
    guard next != index, (0..<screenCount).contains(next) else { return }
    visit.open()
    index = next
    reach()
  }

  /// Where the lesson leads, which waits for its end.
  public var closingAction: ProductAction? { lesson.steps.last.flatMap(Self.action(of:)) }

  /// The place a screen before the last is about.
  public func action(on step: LessonStep) -> ProductAction? {
    step.id == lesson.steps.last?.id ? nil : Self.action(of: step)
  }

  private static func action(of step: LessonStep) -> ProductAction? {
    if case .explanation(let content) = step.content { content.action } else { nil }
  }

  public func openedProduct() {
    visit.open()
    finishAtLast()
    visit.goOn()
  }

  public func leave() { visit.leave() }

  private func question(on step: LessonStep) -> Question? {
    switch step.content {
    case .hook(let hook) where hook.asksGuess: .guess(hook)
    case .activity(let content) where content.template == "categorize":
      (try? content.fields(as: CategorizeFields.self)).map { .sort(content, $0) }
    default: nil
    }
  }

  private func reach() {
    if let step { visit.reach(step.id) }
    finishAtLast()
  }

  /// Opening a lesson of one screen isn't finishing it: something in it was pressed first.
  private func finishAtLast() {
    guard visit.isOpened, index >= lesson.steps.count - 1 else { return }
    finished.keep(lesson.id)
    visit.finish()
  }
}
