import SwiftUI

extension LessonPlayerState {
  var personalHints: Bool {
    guard !practicingAgain, let step = currentStep, case .activity(let content) = step.content,
      content.renderer?.personalHints == true
    else { return false }
    return (revealed[step.id] ?? 0) >= (step.practice?.hints.count ?? 0)
  }
}

struct PracticeHints: View {
  let state: LessonPlayerState
  var personal = false
  var visible = true
  let next: () -> Void
  let reveal: () -> Void
  @Environment(\.scenePhase) private var scene
  @Environment(ActivityWork.self) private var work
  @State private var remaining = Duration.seconds(CodeHintProgress.seconds)
  @State private var best = Double.infinity
  @State private var deadline: ContinuousClock.Instant?
  @State private var hasMissed = false

  var body: some View {
    if state.practiceView == .exercise, let step = state.currentStep,
      case .activity(let content) = step.content,
      let practice = content.practice, !personal
    {
      let count = state.revealed[step.id] ?? 0
      let solution = count >= practice.hints.count
      let active = scene == .active && visible && state.phase == .playing
      VStack(alignment: .leading, spacing: 4) {
        if isStuck(count) {
          if !solution || content.offersSolution {
            Button {
              if solution { reveal() } else { next() }
            } label: {
              Label {
                if solution {
                  Text(
                    "Show solution", tableName: "Player",
                    comment: "Finish a practice without a score and show how it works")
                } else {
                  Text("Hint", tableName: "ActivitiesCode", comment: "Ask for a hint on this task")
                }
              } icon: {
                Image(systemName: solution ? "eye" : "lightbulb")
              }
            }
            .buttonStyle(.ghost.onEdge(.leading))
            .controlSize(.small)
            .disabled(!active)
          }
          if practice.hints.indices.contains(count - 1) {
            CodeHintNote(authored: practice.hints[count - 1].text)
          }
        }
      }
      // The first hint shows by itself once the learner has stopped for a while.
      .task(id: Wait(active: active && count == 0, distance: distance(content))) {
        guard active, count == 0 else {
          if let deadline { remaining = ContinuousClock.now.duration(to: deadline) }
          deadline = nil
          return
        }
        let current = distance(content)
        best = min(best, content.distance(nil))
        if current < best {
          best = current
          deadline = .now.advanced(by: .seconds(CodeHintProgress.seconds))
        }
        let end = deadline ?? .now.advanced(by: remaining)
        deadline = end
        try? await Task.sleep(until: end, clock: .continuous)
        if !Task.isCancelled { next() }
      }
      .onChange(of: state.missedTry != nil) { _, missed in
        if missed { hasMissed = true }
      }
    }
  }

  /// Nothing offers help until the learner tried or stopped: before that it's one more thing to
  /// read.
  private func isStuck(_ shown: Int) -> Bool {
    shown > 0 || hasMissed || work.failed || state.missedTry != nil
  }

  private struct Wait: Equatable {
    let active: Bool
    let distance: Double
  }

  private func distance(_ content: ActivityStepContent) -> Double {
    if work.milestone > 0 { return -Double(work.milestone) }
    if case .activity(let answer) = state.currentAnswer { return content.distance(answer) }
    return content.distance(nil)
  }
}

extension ActivityStepContent {
  func distance(_ answer: ActivityAnswer?) -> Double {
    if let tool { return tool.distance(answer) }
    guard let target = check.numericAnswer,
      let value = usesControls ? reading(answer) : answer?.number
    else { return .infinity }
    return abs(value - target)
  }
}

extension ActivityAnswer {
  static let solution = ActivityAnswer(value: .object(["kind": .string("revealed")]))
}

private struct PracticeProgress: ViewModifier {
  @Environment(ActivityWork.self) private var work: ActivityWork?
  let moves: Int
  let failed: Bool

  func body(content: Content) -> some View {
    content.onChange(of: moves, initial: true) { work?.progress(moves, failed: failed) }
      .onChange(of: failed) { work?.progress(moves, failed: failed) }
  }
}

extension View {
  func practiceProgress(_ moves: Int, failed: Bool) -> some View {
    modifier(PracticeProgress(moves: moves, failed: failed))
  }
}
