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
  private let onShown: () -> Void

  init(lessonID: String, template: String, onShown: @escaping () -> Void) {
    self.onShown = onShown
    self.lessonID = lessonID
    self.template = template
  }

  func focused(_ kind: Components.Schemas.ActivityHintFocus.KindPayload) -> Int? {
    focus?.kind == kind ? focus?.index : nil
  }

  func change() {
    progress.change()
    problem = nil
    focus = nil
  }

  func rerun() {
    problem = nil
    if progress.pending { change() }
    if focus?.kind == .outputRow { focus = nil }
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
    request = CodeHintRequest(previousHint: progress.previous, work: work())
    UsageAnalytics.track(
      .activityHintAsked(lessonID: lessonID, template: template, number: progress.written + 1))
  }

  func resolve(_ result: CodeHintOutcome?) {
    request = nil
    switch result {
    case .hinted(let hint):
      if progress.receive(hint.text) {
        problem = nil
        focus = hint.focus?.value1
        onShown()
        UsageAnalytics.track(
          .activityHintShown(lessonID: lessonID, template: template, number: progress.written))
      }
    case .alreadyAsked, nil:
      progress.cancel()
    case .refused(let refusal):
      focus = nil
      progress.failed(refused: true)
      problem = refusal.limit.map(Problem.limit)
    case .failed:
      focus = nil
      progress.failed(refused: false)
      problem = progress.solution ? nil : .failed
    }
  }
}

/// The visit owns a tap through a change of panes. Only the lesson player installs this adapter.
struct LessonCodeHints: ViewModifier {
  @State private var hints: CodeHints?
  let result: LessonStepResult?
  let load: (CodeHintRequest) async -> CodeHintOutcome?

  init(
    state: LessonPlayerState, step: LessonStep, onShown: @escaping () -> Void,
    load: @escaping (CodeHintRequest) async -> CodeHintOutcome?
  ) {
    self.load = load
    result = state.currentResult
    if state.quickCheck == nil, case .activity(let activity) = step.content,
      activity.template == "codeRunner" || activity.template == "sqlPlayground"
    {
      _hints = State(
        initialValue: CodeHints(
          lessonID: state.lessonId, template: activity.template, onShown: onShown))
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
        guard let hints, correct == true, hints.progress.usedHelp else { return }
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

struct HintNoteShown: PreferenceKey, Equatable {
  let text: String
  let bottom: CGFloat

  static var defaultValue: Self? { nil }
  static func reduce(value: inout Self?, nextValue: () -> Self?) {
    value = nextValue() ?? value
  }
}

struct CodeHintNote: View {
  @Environment(CodeHints.self) private var hints: CodeHints?
  let checked: Bool
  var authored: String?
  @State private var noteHeight: CGFloat = 40
  static let id = "code-hint"

  private static let failed = LocalizedStringResource(
    "We couldn’t get a hint. Try again in a moment.", table: "ActivitiesCode",
    comment: "The hint request failed or was already sent")

  var body: some View {
    let text = hints?.progress.visible ?? authored
    let problem = hints?.problem
    let empty = text == nil && problem == nil
    if !empty || hints?.progress.pending == true || hints?.progress.asked == true {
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
      .frame(minHeight: empty ? noteHeight : 40, alignment: .topLeading)
      .onGeometryChange(for: CGFloat.self, of: \.size.height) { noteHeight = $0 }
      .opacity(checked || empty ? 0 : 1)
      .disabled(checked || empty)
      .accessibilityHidden(checked || empty)
      .id(Self.id)
      .background {
        if !checked, let message = problem == nil ? text : "problem" {
          GeometryReader { geometry in
            Color.clear.preference(
              key: HintNoteShown.self,
              value: HintNoteShown(
                text: message, bottom: geometry.frame(in: .named(Self.id)).maxY))
          }
        }
      }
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
