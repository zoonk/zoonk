import Foundation
import Observation

@MainActor
@Observable
final class PlanEditor {
  enum Latest: Equatable {
    case applied(AppliedPlanChange, sentence: String)
    /// Saved without moving a lesson: what the learner asked is all there is to say.
    case saved(sentence: String)
    case invalid
    case undone
    /// What the change's own words say about why nothing changed, when they say it, and the edits
    /// it asked for, which change nothing until another change does, or until `remedy` joins them.
    case unchanged(sentence: String?, edits: [PlanEdit], remedy: FocusRemedy? = nil)
  }

  private(set) var latest: Latest?
  private(set) var isSaving = false
  var failed = false

  private let goalId: String
  private let store: PlanStore
  @ObservationIgnored private let tasks = ScreenTasks()
  /// Whose date a statement names: the exam's or the goal's end date.
  let dateKind: GoalDateKind

  init(goalId: String, store: PlanStore, dateKind: GoalDateKind = .unknown) {
    self.goalId = goalId
    self.store = store
    self.dateKind = dateKind
  }

  /// Runs a tap's change for the editor's screen, which calls `cancel()` when it goes away. The
  /// store saves the change anyway; the screen gone, the editor shows nothing of it.
  func run(_ work: @escaping @MainActor () async -> Void) {
    tasks.run(work)
  }

  func cancel() {
    tasks.cancel()
  }

  /// What the plan says once the change is saved: each edit's statement, unless the caller has
  /// its own.
  /// `unchanged` words why a change left the plan as it is, when the API says why.
  @discardableResult
  func change(
    _ edits: [PlanEdit], sentence: String? = nil,
    unchanged: ((UnchangedReason, FocusRemedy?) -> String)? = nil
  ) async -> Bool {
    let goalId = goalId
    let operations = edits.compactMap { try? PracticeJSON.recode($0, as: PlanChangeOperation.self) }
    let sentence = sentence ?? PlanChangeWords.statements(operations, dateKind: dateKind)

    return await apply(sentence: sentence, edits: edits, unchanged: unchanged) { api, token in
      try await api.change(token: token, goalId: goalId, edits: edits)
    }
  }

  /// Whether the latest change asked for `edits` and left the plan as it was: asking again changes
  /// nothing, while a change since, such as more time a day, may make room.
  func changedNothing(_ edits: [PlanEdit]) -> Bool {
    guard case .unchanged(_, let unchangedEdits, _) = latest else {
      return false
    }

    return unchangedEdits == edits
  }

  /// Once the learner asks for something else, why their last ask changed nothing no longer holds.
  func forgetUnchanged() {
    if case .unchanged = latest {
      latest = nil
    }
  }

  /// What `edits` would do, without saving; nil when it couldn't be read.
  func preview(_ edits: [PlanEdit]) async -> PlanChangePreview? {
    let goalId = goalId
    let result = await store.ask { api, token in
      try await api.preview(token: token, goalId: goalId, edits: edits)
    }

    guard case .done(let preview) = result else {
      return nil
    }

    return preview
  }

  @discardableResult
  func apply(
    sentence: String, edits: [PlanEdit] = [],
    unchanged: ((UnchangedReason, FocusRemedy?) -> String)? = nil,
    _ request: @escaping (any PlanAPIClient, String) async throws -> PlanChangeOutcome
  ) async -> Bool {
    guard !isSaving else {
      return false
    }

    isSaving = true
    failed = false
    defer { isSaving = false }

    switch await store.change(request) {
    case .done(.applied(let change)):
      latest = .applied(change, sentence: sentence)
      return true
    case .done(.saved):
      latest = .saved(sentence: sentence)
      return true
    case .done(.invalid):
      latest = .invalid
    case .done(.unchanged(let reason, let remedy)):
      latest = .unchanged(
        sentence: reason.flatMap { unchanged?($0, remedy) }, edits: edits, remedy: remedy)
    case .done(.undone):
      latest = .undone
      return true
    case .failed:
      failed = true
    case .obsolete:
      break
    }

    return false
  }

  @discardableResult
  func chooseExamOptions(_ subjects: [String], in group: String) async -> Bool {
    let goalId = goalId
    let choice = PlanChangeOperation(kind: "setExamChoice", group: group, subjects: subjects)

    return await apply(sentence: PlanChangeWords.statement(choice, dateKind: dateKind)) {
      api, token in
      try await api.chooseExamOption(token: token, goalId: goalId, group: group, subjects: subjects)
    }
  }

  func undo() async {
    guard !isSaving, case .applied(let change, _) = latest, change.canUndo else {
      return
    }

    isSaving = true
    failed = false
    defer { isSaving = false }

    switch await store.undo(goalId: goalId, changeId: change.id) {
    case .done(.some): latest = .undone
    case .done(nil), .failed: failed = true
    case .obsolete: break
    }
  }
}
