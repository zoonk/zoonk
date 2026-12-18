import SwiftUI

@MainActor
@Observable
final class CodeHints {
  enum Problem: Equatable {
    case failed
    case limit(HelpLimit)
  }

  var progress = CodeHintProgress()
  private(set) var request: CodeHintRequest?
  private(set) var problem: Problem?
  private var focus: Components.Schemas.ActivityHintFocus?
  let lessonID: String
  let template: String

  init(lessonID: String, template: String) {
    self.lessonID = lessonID
    self.template = template
  }

  func focused(_ kind: Components.Schemas.ActivityHintFocus.KindPayload) -> Int? {
    focus?.kind == kind ? focus?.index : nil
  }

  func edited() {
    progress.change()
    problem = nil
  }

  func change(_ kind: Components.Schemas.ActivityHintFocus.KindPayload? = nil, line: Int? = nil) {
    edited()
    if kind == nil || (focus?.kind == kind && (line == nil || line == focus?.index)) {
      focus = nil
    }
  }

  func clearWhenAvailable(_ limit: HelpLimit) async {
    guard let lift = limit.breakEnd ?? limit.availableAt else { return }
    try? await Task.sleep(for: .seconds(max(0, lift.timeIntervalSinceNow)))
    if !Task.isCancelled, problem == .limit(limit) { problem = nil }
  }

  func ask(work: () -> JSONValue, complete: (ActivityAnswer) -> Void) {
    if progress.solution {
      UsageAnalytics.track(.activitySolutionShown(lessonID: lessonID, template: template))
      complete(ActivityAnswer(value: .object(["kind": .string("revealed")])))
      return
    }
    guard progress.ask() else { return }
    problem = nil
    request = CodeHintRequest(previousHint: progress.previous, work: work())
    UsageAnalytics.track(
      .activityHintAsked(lessonID: lessonID, template: template, number: progress.written + 1))
  }

  func resolve(_ result: CodeHintOutcome?) {
    request = nil
    switch result {
    case .hinted(let hint):
      if progress.receive(hint.text) {
        focus = hint.focus?.value1
        UsageAnalytics.track(
          .activityHintShown(lessonID: lessonID, template: template, number: progress.written))
      }
    case .alreadyAsked:
      progress.failed(alreadyAsked: true)
      problem = .failed
    case .failed, .refused:
      progress.failed(alreadyAsked: false)
      if case .refused(let refusal) = result, let limit = refusal.limit {
        problem = .limit(limit)
      } else {
        problem = .failed
      }
    case nil:
      progress.failed(alreadyAsked: true)
    }
  }
}

/// The visit owns a tap through a change of panes. Only the lesson player installs this adapter.
struct LessonCodeHints: ViewModifier {
  @State private var hints: CodeHints?
  let result: LessonStepResult?
  let load: (CodeHintRequest) async -> CodeHintOutcome?

  init(
    state: LessonPlayerState, step: LessonStep,
    load: @escaping (CodeHintRequest) async -> CodeHintOutcome?
  ) {
    self.load = load
    result = state.currentResult
    if state.quickCheck == nil, case .activity(let activity) = step.content,
      activity.template == "codeRunner" || activity.template == "sqlPlayground"
    {
      _hints = State(initialValue: CodeHints(lessonID: state.lessonId, template: activity.template))
    }
  }

  func body(content: Content) -> some View {
    content
      .environment(hints)
      .task(id: result == nil ? hints?.request?.id : nil) {
        guard let hints, let request = hints.request, result == nil else { return }
        let outcome = await load(request)
        guard !Task.isCancelled, hints.request?.id == request.id else { return }
        hints.resolve(outcome)
      }
      .onChange(of: result?.isCorrect) { _, correct in
        guard let hints, correct == true, hints.progress.previous != nil else { return }
        UsageAnalytics.track(
          .activityMatchedAfterHint(lessonID: hints.lessonID, template: hints.template))
      }
  }
}

struct CodeHintButton: View {
  @Environment(\.scenePhase) private var scenePhase
  let hints: CodeHints
  let checked: Bool
  let running: Bool
  let work: () -> JSONValue
  let complete: (ActivityAnswer) -> Void

  var body: some View {
    let progress = hints.progress
    let waiting =
      !checked && !running && !progress.asked && !progress.offered && scenePhase == .active
    BusyButton(isBusy: progress.pending && !checked, icon: progress.solution ? .code : .explain) {
      hints.ask(work: work, complete: complete)
    } label: {
      ZStack {
        Text("Hint", tableName: "ActivitiesCode", comment: "Ask for a hint on this program")
          .opacity(progress.solution ? 0 : 1).accessibilityHidden(progress.solution)
        Text("Solution", tableName: "ActivitiesCode", comment: "Reveal the working code")
          .opacity(progress.solution ? 1 : 0).accessibilityHidden(!progress.solution)
      }
    }
    .buttonStyle(.outline)
    .disabled(checked || running)
    .overlay(alignment: .topTrailing) {
      if progress.offered && !progress.asked && !checked {
        Circle().fill(Color(.foreground)).frame(width: 8, height: 8).padding(4)
          .allowsHitTesting(false).accessibilityHidden(true)
      }
    }
    .task(id: waiting ? progress.clock : nil) {
      guard waiting else { return }
      let started = ContinuousClock.now
      try? await Task.sleep(for: progress.remaining)
      if hints.progress.clock == progress.clock {
        hints.progress.elapsed(started.duration(to: .now))
      }
    }
  }
}

struct ActivityHintRow<Content: View>: View {
  @ViewBuilder let content: Content

  var body: some View {
    Label {
      content.typeStyle(.body)
    } icon: {
      Image(systemName: "lightbulb").foregroundStyle(.vizHighlight)
    }
  }
}

struct HintNoteShown: PreferenceKey {
  static var defaultValue: String? { nil }
  static func reduce(value: inout String?, nextValue: () -> String?) {
    value = nextValue() ?? value
  }
}

struct CodeHintNote: View {
  @Environment(CodeHints.self) private var hints: CodeHints?
  let checked: Bool
  var authored: String?
  static let id = "code-hint"

  private static let failed = LocalizedStringResource(
    "We couldn’t get a hint. Try again in a moment.", table: "ActivitiesCode",
    comment: "The hint request failed or was already sent")

  var body: some View {
    let text = hints?.progress.previous ?? authored
    let problem = hints?.problem
    if text != nil || problem != nil || hints?.progress.pending == true {
      Group {
        switch problem {
        case .limit(let limit):
          LimitNotice(limit: limit)
            .task(id: limit) { await hints?.clearWhenAvailable(limit) }
        case .failed:
          Text(Self.failed).typeStyle(.note).foregroundStyle(.mutedForeground)
        case nil:
          ActivityHintRow {
            if let text { LessonRichText(text) }
          }
        }
      }
      .frame(minHeight: 40, alignment: .topLeading)
      .opacity(checked ? 0 : 1)
      .disabled(checked)
      .accessibilityHidden(checked)
      .id(Self.id)
      .preference(key: HintNoteShown.self, value: checked ? nil : problem == nil ? text : "problem")
      .announcesStatus(checked ? nil : announcement(problem, text))
    }
  }

  private func announcement(_ problem: CodeHints.Problem?, _ text: String?) -> String? {
    switch problem {
    case .limit(let limit): limit.words().said
    case .failed: String(localized: Self.failed)
    case nil: text.map { LessonRichText.spoken($0) }
    }
  }
}
