import Foundation
import Observation

@MainActor
@Observable
final class PlanEditor {
  enum Latest: Equatable {
    case applied(AppliedPlanChange, sentence: String)
    /// Saved without moving a lesson: what the learner asked is all there is to say.
    case saved(sentence: String)
    /// The plan no longer allows it, and the screen's own words for that when it has them.
    case invalid(sentence: String?)
    case undone
    /// What the change's own words say about why nothing changed, when they say it, and the edits
    /// it asked for, which change nothing until another change does.
    case unchanged(sentence: String?, edits: [PlanEdit])
  }

  private(set) var latest: Latest?
  private var pending: UUID?
  var isSaving: Bool { pending != nil }
  var failed = false
  /// The plan moved on, so its latest change can't be undone any more: said as that, never as a
  /// save that didn't go through.
  private(set) var undoRefused = false

  private let goalId: String
  private let store: PlanStore
  @ObservationIgnored private let tasks = ScreenTasks()

  init(goalId: String, store: PlanStore) {
    self.goalId = goalId
    self.store = store
  }

  /// Runs a tap's change for the editor's screen, which calls `cancel()` when it goes away. The
  /// store saves the change anyway; the screen gone, the editor shows nothing of it.
  func run(_ work: @escaping @MainActor () async -> Void) {
    tasks.run(work)
  }

  func cancel() {
    tasks.cancel()
    pending = nil
    failed = false
    undoRefused = false
  }

  /// What the plan says once the change is saved: each edit's statement, unless the caller has
  /// its own.
  /// `unchanged` words why a change left the plan as it is, when the API says why; `refused`, that
  /// the plan no longer allows it.
  @discardableResult
  func change(
    _ edits: [PlanEdit], sentence: String? = nil,
    unchanged: ((UnchangedReason) -> String)? = nil, refused: String? = nil
  ) async -> Bool {
    let goalId = goalId
    let operations = edits.compactMap { try? PracticeJSON.recode($0, as: PlanChangeOperation.self) }
    let sentence = sentence ?? PlanChangeWords.statements(operations)

    return await apply(sentence: sentence, edits: edits, unchanged: unchanged, refused: refused) {
      api, token in
      try await api.change(token: token, goalId: goalId, edits: edits)
    }
  }

  /// Whether the latest change asked for `edits` and left the plan as it was: asking again changes
  /// nothing, while a change since may make room.
  func changedNothing(_ edits: [PlanEdit]) -> Bool {
    guard case .unchanged(_, let unchangedEdits) = latest else {
      return false
    }

    return unchangedEdits == edits
  }

  /// Once the learner asks for something else, why their last ask saved nothing no longer holds.
  func forgetUnsaved() {
    switch latest {
    case .unchanged, .invalid: latest = nil
    default: break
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
    unchanged: ((UnchangedReason) -> String)? = nil, refused: String? = nil,
    _ request: @escaping (any PlanAPIClient, String) async throws -> PlanChangeOutcome
  ) async -> Bool {
    let tap = UUID()
    pending = tap
    failed = false
    undoRefused = false
    defer { if pending == tap { pending = nil } }

    let result = await store.change(request)
    guard pending == tap, !Task.isCancelled else { return false }
    switch result {
    case .done(.applied(let change)):
      latest = .applied(change, sentence: sentence)
      return true
    case .done(.saved):
      latest = .saved(sentence: sentence)
      return true
    case .done(.invalid):
      latest = .invalid(sentence: refused)
    case .done(.unchanged(let reason)):
      latest = .unchanged(sentence: reason.flatMap { unchanged?($0) }, edits: edits)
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

    return await apply(sentence: PlanChangeWords.statement(choice)) {
      api, token in
      try await api.chooseExamOption(token: token, goalId: goalId, group: group, subjects: subjects)
    }
  }

  func undo() async {
    guard !isSaving, case .applied(let change, _) = latest, change.canUndo else {
      return
    }

    let tap = UUID()
    pending = tap
    failed = false
    undoRefused = false
    defer { if pending == tap { pending = nil } }

    let result = await store.undo(goalId: goalId, changeId: change.id)
    guard pending == tap, !Task.isCancelled else { return }
    switch result {
    case .done(.some): latest = .undone
    case .done(nil):
      if case .applied(_, let sentence) = latest {
        latest = .applied(change.withoutUndo, sentence: sentence)
      }
      undoRefused = true
    case .failed: failed = true
    case .obsolete: break
    }
  }
}
