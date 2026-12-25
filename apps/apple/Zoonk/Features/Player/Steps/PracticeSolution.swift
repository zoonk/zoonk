import SwiftUI

/// The way out of a practice's whole tool, where "Show me" finishes one of its turns. A program's
/// own hints end in it.
struct PracticeSolution: View {
  let state: LessonPlayerState
  var hasOwnHints = false
  let reveal: () -> Void

  var body: some View {
    if state.practiceView == .exercise, case .activity(let content) = state.currentStep?.content,
      content.offersSolution, !hasOwnHints
    {
      Button(action: reveal) {
        Label {
          Text(
            "Show solution", tableName: "Player",
            comment: "Finish a practice without a score and show how it works")
        } icon: {
          Image(systemName: "eye")
        }
      }
      .buttonStyle(.ghost.onEdge(.leading))
      .controlSize(.small)
      .disabled(state.phase != .playing)
    }
  }
}

extension LessonPlayerState {
  /// A program's own hints are for its first try.
  var hasOwnHints: Bool {
    guard !practicingAgain, case .activity(let content) = currentStep?.content else { return false }
    return content.renderer?.personalHints == true
  }
}

extension ActivityAnswer {
  static let solution = ActivityAnswer(value: .object(["kind": .string("revealed")]))
}
