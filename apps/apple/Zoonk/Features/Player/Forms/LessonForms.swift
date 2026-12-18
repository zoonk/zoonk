import Foundation
import Observation

private struct PresentationRequest: Encodable {
  let action: String
  let form: LessonForm
  let stepId: String
}

extension LessonPlayerAPI {
  /// How the lesson's first explanation shows for the goal. Nil when the lesson has none to vary.
  func presentation(goalId: String, lessonId: String, token: String) async throws
    -> LessonPresentation?
  {
    let output = try await clients.perform(token: token) {
      try await $0.getLessonPresentation(path: .init(goalId: goalId, lessonId: lessonId))
    }

    switch output {
    case .ok(let response): return try response.body.json
    case .unauthorized: throw APIError.unauthorized
    case .notFound, .badRequest: return nil
    case .internalServerError, .undocumented: throw APIError.network
    }
  }

  /// `prepare` asks for a missing form, which comes back only once it passed its checks; `picked`
  /// records the learner's flip. Nil when the form can't be had.
  func changePresentation(
    goalId: String, lessonId: String, action: String, form: LessonForm, stepId: String,
    token: String
  ) async throws -> LessonPresentation? {
    let body: Operations.ChangeLessonPresentation.Input.Body.JsonPayload = try StudyJSON.recode(
      PresentationRequest(action: action, form: form, stepId: stepId))

    let output = try await clients.perform(token: token) {
      try await $0.changeLessonPresentation(
        path: .init(goalId: goalId, lessonId: lessonId), body: .json(body))
    }

    switch output {
    case .ok(let response): return try response.body.json
    case .unauthorized: throw APIError.unauthorized
    case .notFound, .badRequest: return nil
    case .internalServerError, .undocumented: throw APIError.network
    }
  }
}

/// The forms a lesson's first explanation can flip between, and the one the learner picked. The
/// player's store keeps it, so a flip and its request outlive a fold or a resize; what the learner
/// moved on each form stays in that form's own work.
@MainActor
@Observable
final class LessonForms {
  /// One flip: the lesson's own screen (`original`), a drawing or view that's ready, or one that
  /// can be prepared. `shown` names it by what it draws.
  struct Entry: Hashable {
    let key: String
    let form: LessonForm
    let shown: LessonForm
    var content: LessonFormContent?
  }

  struct Pick: Equatable {
    let key: String
    /// The applied drawing it was picked against: a newer one leads again.
    let changeId: String?
  }

  static let original = "original"

  private(set) var view: LessonPresentation?
  private(set) var picks: [String: Pick] = [:]
  private(set) var preparing: [String: String] = [:]
  private(set) var unavailable: Set<String> = []

  @ObservationIgnored private let send:
    @MainActor (String, LessonForm, String) async -> LessonPresentation?
  @ObservationIgnored private var tasks: [String: Task<Void, Never>] = [:]

  init(
    view: LessonPresentation?,
    send:
      @escaping @MainActor (_ action: String, _ form: LessonForm, _ stepId: String) async ->
      LessonPresentation?
  ) {
    self.view = view
    self.send = send
  }

  private func view(_ stepId: String) -> LessonPresentation? {
    view?.stepId == stepId ? view : nil
  }

  func ready(_ stepId: String, applied: AppliedFigure?) -> [LessonFormContent] {
    let ready = view(stepId)?.ready ?? []

    guard let applied else { return ready }
    return [.drawing(form: applied.form, explore: applied.explore)]
      + ready.filter { $0.form != applied.form }
  }

  /// Main's `listForms`: the lesson's own screen stays among the flips even when a drawing of the
  /// same form replaced it, and two views that would carry the same name keep one, the one on
  /// screen, else the first. A drawing with sliders is named Explore, whatever form asked for it.
  func entries(_ stepId: String, applied: AppliedFigure?) -> [Entry] {
    let view = view(stepId)
    let selected = selected(stepId, applied: applied)

    let entries =
      (view?.original.map { [Entry(key: Self.original, form: $0, shown: $0)] } ?? [])
      + ready(stepId, applied: applied).map {
        Entry(key: $0.form.rawValue, form: $0.form, shown: $0.shownForm, content: $0)
      }
      + (view?.available ?? []).map { Entry(key: $0.rawValue, form: $0, shown: $0) }

    var kept: [Entry] = []

    for entry in entries.filter({ $0.key == selected }) + entries.filter({ $0.key != selected })
    where !kept.contains(where: { $0.key == entry.key || $0.shown == entry.shown }) {
      kept.append(entry)
    }

    return entries.filter(kept.contains)
  }

  /// Buddy drawings applied before, as the lesson's read or a later answer lists them.
  var readApplied: [AppliedFigure] {
    view?.applied ?? []
  }

  /// The screen as written shows unless an applied drawing or another form leads it.
  func showsOriginal(_ stepId: String, applied: AppliedFigure?) -> Bool {
    let selected = selected(stepId, applied: applied)
    return selected == nil || selected == Self.original
  }

  /// What shows in place of the screen as written, when another form leads it.
  func shown(_ stepId: String, applied: AppliedFigure?) -> Entry? {
    let selected = selected(stepId, applied: applied)
    return entries(stepId, applied: applied).first { $0.key == selected && $0.content != nil }
  }

  /// The learner's settings leave this explanation's picture out; its words and the rest stay.
  func hidesPicture(_ stepId: String) -> Bool {
    view?.suppressedPictureStepIds?.contains(stepId) == true
  }

  func worldLine(_ stepId: String) -> String? {
    view(stepId)?.worldLine
  }

  /// The learner's flip, else an applied drawing, else the goal's lead form.
  func selected(_ stepId: String, applied: AppliedFigure?) -> String? {
    if let pick = picks[stepId], pick.changeId == applied?.changeId {
      return pick.key
    }

    if let applied {
      return applied.form.rawValue
    }

    let view = view(stepId)
    return view?.lead == view?.original ? view.map { _ in Self.original } : view?.lead?.rawValue
  }

  /// A form that isn't ready is prepared first, and the visible one stays until it passes its
  /// checks; one that can't be had says so and leaves the screen as it was.
  func flip(_ stepId: String, to entry: Entry, applied: AppliedFigure?) {
    guard preparing[stepId] == nil else { return }
    unavailable.remove(stepId)

    let needsPreparing = entry.content == nil && entry.key != Self.original

    tasks[stepId] = Task {
      if needsPreparing {
        preparing[stepId] = entry.key
        let prepared = await send("prepare", entry.form, stepId)
        preparing[stepId] = nil

        if let prepared, prepared.stepId == stepId {
          view = LessonPresentation(
            stepId: prepared.stepId, original: prepared.original, lead: prepared.lead,
            ready: prepared.ready, available: prepared.available, worldLine: prepared.worldLine,
            applied: prepared.applied ?? view?.applied,
            suppressedPictureStepIds: prepared.suppressedPictureStepIds
              ?? view?.suppressedPictureStepIds)
        }

        guard !Task.isCancelled,
          prepared?.ready.contains(where: { $0.form == entry.form }) == true
        else {
          unavailable.insert(stepId)
          return
        }
      }

      picks[stepId] = Pick(key: entry.key, changeId: applied?.changeId)
      _ = await send("picked", entry.form, stepId)
    }
  }

  func leave() {
    for task in tasks.values { task.cancel() }
    tasks = [:]
    preparing = [:]
    unavailable = []
  }
}

extension LessonFormContent {
  /// What a flip calls it: a drawing the learner changes with sliders is Explore.
  var shownForm: LessonForm {
    if case .drawing(_, let explore) = self, explore.template == "formulaModel" {
      return .explorable
    }

    return form
  }
}

/// Buddy drawings the learner applied this session, by the screen they were asked from, and the
/// ones they took back. A lesson read brings the ones applied before.
@MainActor
@Observable
final class AppliedFigures {
  private var applied: [AppliedFigure] = []
  private var undone: Set<String> = []

  /// The newest drawing applied to a screen, from this session or the lesson's read.
  func figure(for stepId: String, read: [AppliedFigure] = []) -> AppliedFigure? {
    (applied + read).first { $0.stepId == stepId && !undone.contains($0.changeId) }
  }

  /// What a teaching change's answer leaves on its screen: its drawing once applied, nothing once
  /// undone. A table, a scene or worked steps lead no screen.
  func record(_ answer: Components.Schemas.TeachingChangeDecision, stepId: String) {
    let changeId = answer.change.id

    switch answer.change.status {
    case .undone:
      undone.insert(changeId)
      applied.removeAll { $0.changeId == changeId }
    case .applied:
      guard let figure = answer.figure?.value1, let content = figure.content, figure.form.isDrawn,
        answer.change.reach.contains(.screen)
      else {
        return
      }

      undone.remove(changeId)
      applied.removeAll { $0.changeId == changeId }
      applied.insert(
        AppliedFigure(changeId: changeId, explore: content, form: figure.form, stepId: stepId),
        at: 0)
    case .proposed, .unrecognized:
      break
    }
  }

  func reset() {
    applied = []
    undone = []
  }
}
