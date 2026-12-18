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
  struct Pick: Equatable {
    let form: LessonForm
    /// The applied drawing it was picked against: a newer one leads again.
    let changeId: String?
  }

  private(set) var view: LessonPresentation?
  private(set) var picks: [String: Pick] = [:]
  private(set) var preparing: [String: LessonForm] = [:]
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

  /// The screen's forms, applied drawing first, then the original, the ready ones and the ones that
  /// can be prepared.
  func forms(_ stepId: String, applied: AppliedFigure?) -> [LessonForm] {
    let view = view?.stepId == stepId ? view : nil
    var forms: [LessonForm] = []

    for form in [view?.original].compactMap(\.self) + ready(stepId, applied: applied).map(\.form)
      + (view?.available ?? []) where !forms.contains(form)
    {
      forms.append(form)
    }

    return forms
  }

  func ready(_ stepId: String, applied: AppliedFigure?) -> [LessonFormContent] {
    let ready = view?.stepId == stepId ? view?.ready ?? [] : []

    guard let applied else { return ready }
    return [.drawing(form: applied.form, explore: applied.explore)]
      + ready.filter { $0.form != applied.form }
  }

  /// Buddy drawings applied before, as the lesson's read or a later answer lists them.
  var readApplied: [AppliedFigure] {
    view?.applied ?? []
  }

  /// The screen as written shows unless an applied drawing or another form leads it.
  func showsOriginal(_ stepId: String, applied: AppliedFigure?) -> Bool {
    let selected = selected(stepId, applied: applied)
    return !(applied != nil && applied?.form == selected) && selected == original(stepId)
  }

  func original(_ stepId: String) -> LessonForm? {
    view?.stepId == stepId ? view?.original : nil
  }

  func worldLine(_ stepId: String) -> String? {
    view?.stepId == stepId ? view?.worldLine : nil
  }

  /// The learner's flip, else an applied drawing, else the goal's lead form.
  func selected(_ stepId: String, applied: AppliedFigure?) -> LessonForm? {
    if let pick = picks[stepId], pick.changeId == applied?.changeId {
      return pick.form
    }

    return applied?.form ?? (view?.stepId == stepId ? view?.lead : nil)
  }

  /// A form that isn't ready is prepared first, and the visible one stays until it passes its
  /// checks; one that can't be had says so and leaves the screen as it was.
  func flip(_ stepId: String, to form: LessonForm, applied: AppliedFigure?) {
    guard preparing[stepId] == nil else { return }
    unavailable.remove(stepId)

    let isReady = ready(stepId, applied: applied).contains { $0.form == form }
    let needsPreparing =
      !isReady && form != original(stepId) && view?.available.contains(form) == true

    tasks[stepId] = Task {
      if needsPreparing {
        preparing[stepId] = form
        let prepared = await send("prepare", form, stepId)
        preparing[stepId] = nil

        if let prepared, prepared.stepId == stepId {
          view = LessonPresentation(
            stepId: prepared.stepId, original: prepared.original, lead: prepared.lead,
            ready: prepared.ready, available: prepared.available, worldLine: prepared.worldLine,
            applied: prepared.applied ?? view?.applied)
        }

        guard !Task.isCancelled,
          prepared?.ready.contains(where: { $0.form == form }) == true
        else {
          unavailable.insert(stepId)
          return
        }
      }

      picks[stepId] = Pick(form: form, changeId: applied?.changeId)
      _ = await send("picked", form, stepId)
    }
  }

  func leave() {
    for task in tasks.values { task.cancel() }
    tasks = [:]
    preparing = [:]
    unavailable = []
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
