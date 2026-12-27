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
  let lastAuthored: String?
  private let work: ActivityWork?
  var isPractice: Bool { work != nil }

  private struct Ladder: Codable, Equatable {
    let failed: Bool
    let hint: Components.Schemas.ActivityHint?
    let previous: String?
    let solution: Bool
    let written: Int

    func encode(to encoder: Encoder) throws {
      var values = encoder.container(keyedBy: CodingKeys.self)
      try values.encode(failed, forKey: .failed)
      try values.encode(hint, forKey: .hint)
      try values.encodeIfPresent(previous, forKey: .previous)
      try values.encode(solution, forKey: .solution)
      try values.encode(written, forKey: .written)
    }
  }

  private func save() {
    let hint = progress.visible.map {
      Components.Schemas.ActivityHint(focus: focus.map { .init(value1: $0) }, text: $0)
    }
    work?.set(
      Ladder(
        failed: progress.failedOnce, hint: hint, previous: progress.previous,
        solution: progress.solution, written: progress.written), for: "ladder")
  }

  init(
    lessonID: String, template: String, work: ActivityWork? = nil, lastAuthored: String? = nil,
    onShown: @escaping () -> Void
  ) {
    self.onShown = onShown
    self.lessonID = lessonID
    self.template = template
    self.work = work
    self.lastAuthored = lastAuthored
    if let ladder: Ladder = work?.value("ladder") {
      progress = CodeHintProgress(
        written: ladder.written, solution: ladder.solution, failed: ladder.failed,
        previous: ladder.previous, visible: ladder.hint?.text)
      focus = ladder.hint?.focus?.value1
    }
  }

  func focused(_ kind: Components.Schemas.ActivityHintFocus.KindPayload) -> Int? {
    focus?.kind == kind ? focus?.index : nil
  }

  func change() {
    progress.change()
    problem = nil
    focus = nil
    if progress.asked { save() }
  }

  func rerun() {
    problem = nil
    if progress.pending { change() }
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
    defer { save() }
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
  let personal: Bool
  let result: LessonStepResult?
  let load: (CodeHintRequest) async -> CodeHintOutcome?

  init(
    state: LessonPlayerState, step: LessonStep, work: ActivityWork, onShown: @escaping () -> Void,
    load: @escaping (CodeHintRequest) async -> CodeHintOutcome?
  ) {
    personal = step.practice == nil || state.personalHints
    self.load = load
    result = state.currentResult
    if state.quickCheck == nil, case .activity(let activity) = step.content,
      activity.renderer?.personalHints == true
    {
      _hints = State(
        initialValue: CodeHints(
          lessonID: state.lessonId, template: activity.template,
          work: step.practice == nil ? nil : work, lastAuthored: step.practice?.hints.last?.text,
          onShown: onShown))
    }
  }

  func body(content: Content) -> some View {
    content
      .environment(personal ? hints : nil)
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

struct SandboxHints: View {
  @Environment(CodeHints.self) private var hints: CodeHints?
  let context: ActivityCanvasContext
  let running: Bool
  var authored: String?
  let work: () -> JSONValue

  var body: some View {
    if context.phase != .explore, !context.preview,
      hints != nil || (!context.isPractice && authored != nil)
    {
      let checked = context.phase != .answering
      VStack(alignment: .leading, spacing: 4) {
        if let hints {
          CodeHintButton(
            hints: hints, running: running || checked, work: work, complete: context.complete)
        }
        CodeHintNote(checked: checked, authored: hints?.lastAuthored ?? authored)
      }
      .opacity(checked ? 0 : 1)
      .disabled(checked)
      .accessibilityHidden(checked)
    }
  }
}

private struct CodeHintButton: View {
  @Environment(\.scenePhase) private var scenePhase
  let hints: CodeHints
  let running: Bool
  let work: () -> JSONValue
  let complete: (ActivityAnswer) -> Void

  var body: some View {
    let progress = hints.progress
    let waiting =
      !hints.isPractice && !running && !progress.asked && !progress.offered
      && scenePhase == .active
    BusyButton(
      isBusy: progress.pending,
      icon: progress.solution ? (hints.isPractice ? .reveal : .code) : .explain
    ) {
      hints.ask(work: work, complete: complete)
    } label: {
      ZStack {
        Text("Hint", tableName: "ActivitiesCode", comment: "Ask for a hint on this program")
          .opacity(progress.solution ? 0 : 1).accessibilityHidden(progress.solution)
        Group {
          if hints.isPractice {
            Text(
              "Show solution", tableName: "Player",
              comment: "Finish a practice without a score and show how it works")
          } else {
            Text("Solution", tableName: "ActivitiesCode", comment: "Reveal the working code")
          }
        }
        .opacity(progress.solution ? 1 : 0).accessibilityHidden(!progress.solution)
      }
    }
    .buttonStyle(.ghost.onEdge(.leading))
    .controlSize(.small)
    .disabled(running)
    .overlay(alignment: .topTrailing) {
      if progress.offered && !progress.asked {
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
  @Environment(LearnerSummaryStore.self) private var summary: LearnerSummaryStore?
  @ViewBuilder let content: Content

  var body: some View {
    Label {
      content.typeStyle(.body)
    } icon: {
      let buddy = summary?.summary.value?.buddy ?? BuddyLook()
      BuddyFace(kind: buddy.kind, glasses: buddy.glasses).frame(width: 24, height: 24)
        .accessibilityHidden(true)
    }
  }
}

struct CodeHintNote: View {
  @Environment(CodeHints.self) private var hints: CodeHints?
  var checked = false
  var authored: String?

  private static let failed = LocalizedStringResource(
    "We couldn’t get a hint. Try again in a moment.", table: "ActivitiesCode",
    comment: "The hint request failed or was already sent")

  var body: some View {
    let text = hints?.progress.visible ?? authored
    let problem = hints?.problem
    if text != nil || problem != nil {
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
