import SwiftUI

extension LessonPlayerState {
  @MainActor var practiceNote: BarNote? {
    guard practiceView == .exercise, let step = currentStep, let hints = step.practice?.hints,
      let shown = revealed[step.id], hints.indices.contains(shown - 1)
    else { return nil }
    let text = hints[shown - 1].text
    return BarNote {
      CodeHintNote(checked: false, authored: text, inBar: true)
    }
  }

  var personalHints: Bool {
    guard !practicingAgain, let step = currentStep, case .activity(let content) = step.content,
      ["codeRunner", "sqlPlayground"].contains(content.template)
    else { return false }
    return (revealed[step.id] ?? 0) >= (step.practice?.hints.count ?? 0)
  }
}

struct PracticeHintAction: View {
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

  var body: some View {
    if state.practiceView == .exercise, let step = state.currentStep,
      case .activity(let content) = step.content,
      let practice = content.practice, !personal
    {
      let count = state.revealed[step.id] ?? 0
      let solution = count >= practice.hints.count
      let active = scene == .active && visible && state.phase == .playing
      if !solution || !content.check.isExplore {
        Button {
          if solution { reveal() } else { next() }
        } label: {
          if solution {
            Text(
              "Show solution", tableName: "Player",
              comment: "Finish a practice without a score and show how it works")
          } else {
            Text("Hint", tableName: "ActivitiesCode", comment: "Ask for a hint on this task")
          }
        }
        .buttonStyle(.outline.tight)
        .disabled(!active)
        .task(
          id: Wait(active: active && count == 0, failed: work.failed, distance: distance(content))
        ) {
          guard active, count == 0 else {
            if let deadline { remaining = ContinuousClock.now.duration(to: deadline) }
            deadline = nil
            return
          }
          if work.failed {
            next()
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
      }
    }
  }

  private struct Wait: Equatable {
    let active, failed: Bool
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
    if template == "sheet", let fields = try? fields(as: SheetFields.self) {
      return abs(fields.remainder(answer?.positions ?? fields.initial) ?? .infinity)
    }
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
