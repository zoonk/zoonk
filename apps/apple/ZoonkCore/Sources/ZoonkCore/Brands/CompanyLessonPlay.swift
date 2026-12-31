import Foundation
import Observation

/// One visit to a company's lesson. It plays on the device alone: no run, no saved answer and
/// nothing to come back to.
@MainActor
@Observable
public final class CompanyLessonPlay {
  public let lesson: CompanyLesson
  public private(set) var index = 0
  private var picks: [String: String] = [:]
  private var results: [String: LessonStepResult] = [:]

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

  public func pick(on step: LessonStep) -> String? { picks[step.id] }
  public func result(of step: LessonStep) -> LessonStepResult? { results[step.id] }

  public var asksGuess: Bool { step.flatMap(guess(on:)) != nil }

  public func pick(_ optionID: String, on step: LessonStep) {
    guard results[step.id] == nil else { return }
    visit.open()
    picks[step.id] = optionID
  }

  public func seeAnswer() {
    guard let step, let hook = guess(on: step) else { return }
    visit.open()
    let grade = picks[step.id].flatMap { LessonGrading.gradeHook(hook, optionId: $0) }
    results[step.id] = (grade ?? LessonGrading.revealHook(hook)).map { LessonStepResult($0) }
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

  private func guess(on step: LessonStep) -> HookContent? {
    guard case .hook(let hook) = step.content, hook.asksGuess, results[step.id] == nil else {
      return nil
    }
    return hook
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
