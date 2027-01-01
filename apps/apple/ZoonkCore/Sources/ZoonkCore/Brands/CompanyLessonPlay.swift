import Foundation
import Observation

/// One visit to a company's lesson. It plays on the device alone, with no run and no saved answer. Left
/// halfway, it opens where someone was; finished, it starts over.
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
  @ObservationIgnored private let left: LeftCompanyLessons
  @ObservationIgnored private var isFinished = false

  public init(
    lesson: CompanyLesson, finished: FinishedCompanyLessons, left: LeftCompanyLessons,
    visit: CompanyLessonVisit
  ) {
    self.lesson = lesson
    self.finished = finished
    self.left = left
    self.visit = visit
    if let place = left.place(in: lesson.id) { open(at: place) }
    reach()
  }

  /// Said at once: a finish counts only some seconds after the opening, and the end may be a press away.
  private func open(at place: LeftCompanyLessons.Place) {
    guard let index = lesson.steps.firstIndex(where: { $0.id == place.stepID }) else { return }
    visit.open()
    self.index = index

    for step in lesson.steps {
      guard let pick = place.guesses[step.id], case .guess(let hook) = question(on: step) else {
        continue
      }
      if !pick.isEmpty { answers[step.id] = .hookGuess(optionId: pick) }
      results[step.id] = result(of: hook, pick: pick)
    }
  }

  private func keepPlace() {
    guard visit.isOpened, !isFinished, let step else { return }
    let guesses = lesson.steps.compactMap { step -> (String, String)? in
      guard results[step.id] != nil, case .guess = question(on: step) else { return nil }
      return (step.id, pick(on: step) ?? "")
    }
    left.keep(
      .init(stepID: step.id, guesses: Dictionary(guesses, uniquingKeysWith: { $1 })),
      in: lesson.id)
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
      results[step.id] = result(of: hook, pick: pick(on: step))
      keepPlace()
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

  private func result(of hook: HookContent, pick: String?) -> LessonStepResult? {
    let grade = pick.flatMap { LessonGrading.gradeHook(hook, optionId: $0) }
    return (grade ?? LessonGrading.revealHook(hook)).map { LessonStepResult($0) }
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
    keepPlace()
  }

  /// Opening a lesson of one screen isn't finishing it: something in it was pressed first.
  private func finishAtLast() {
    guard visit.isOpened, index >= lesson.steps.count - 1 else { return }
    isFinished = true
    finished.keep(lesson.id)
    left.forget(lesson.id)
    visit.finish()
  }
}
