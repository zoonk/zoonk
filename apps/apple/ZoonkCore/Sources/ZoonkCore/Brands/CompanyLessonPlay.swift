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

  /// Its screens, then a last one that says it's done, unless it ends on the way into the product.
  public var screenCount: Int { lesson.steps.count + (endsInProduct ? 0 : 1) }
  public var isAtEnd: Bool { index == screenCount - 1 }
  public var canGoBack: Bool { index > 0 }

  /// Nil on the screen that says it's done.
  public var step: LessonStep? { step(at: index) }

  public func step(at index: Int) -> LessonStep? {
    lesson.steps.indices.contains(index) ? lesson.steps[index] : nil
  }

  public func pick(on step: LessonStep) -> String? { picks[step.id] }
  public func result(of step: LessonStep) -> LessonStepResult? { results[step.id] }

  /// The guess on this screen still hides its answer.
  public var asksGuess: Bool { step.flatMap(guess(on:)) != nil }

  public func pick(_ optionID: String, on step: LessonStep) {
    guard results[step.id] == nil else { return }
    visit.open()
    picks[step.id] = optionID
  }

  /// With a pick or without one.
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

  public func openedProduct() {
    visit.open()
    finish()
    visit.goOn()
  }

  public func leave() { visit.leave() }

  private var endsInProduct: Bool {
    if case .explanation(let content) = lesson.steps.last?.content {
      content.action != nil
    } else {
      false
    }
  }

  private func guess(on step: LessonStep) -> HookContent? {
    guard case .hook(let hook) = step.content, hook.asksGuess, results[step.id] == nil else {
      return nil
    }
    return hook
  }

  private func reach() {
    if let step { visit.reach(step.id) }
    if index >= lesson.steps.count - 1 { finish() }
  }

  /// Opening a lesson of one screen isn't finishing it: something in it was pressed first.
  private func finish() {
    guard visit.isOpened else { return }
    finished.keep(lesson.id)
    visit.finish()
  }
}
