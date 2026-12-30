import SwiftUI

struct LearnActions: View {
  let next: GoalNext
  let stop: GoalStop?
  let busy: LearnGoalView.Tap?
  /// Opening the next stop failed, so it can be tried again or skipped.
  let failed: Bool
  let tap: (LearnGoalView.Tap) -> Void

  var body: some View {
    if let stop, stop.kind != .lesson || stop.lessonId != nil {
      stopActions(stop)
    } else {
      lessonsAction
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
    }
  }

  @ViewBuilder
  private func stopActions(_ stop: GoalStop) -> some View {
    if let limit = stop.hold?.helpLimit {
      LimitLogIn(limit: limit)
        .disabled(busy != nil)

      LimitWayOn(limit: limit)
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
        .disabled(busy != nil)
    } else {
      if busy == .skip || (stop.canSkip && (stop.isLongTask || stop.kind == .review || failed)) {
        button(.skip) {
          Text(
            "Skip", tableName: "Home",
            comment:
              "Leaves out a long task, such as a mock exam, and goes on to the next lessons."
          )
        }
        .buttonStyle(.outline)
      }

      button(.main) {
        if failed {
          Text("Try again", tableName: "Home", comment: "Opens the day's next step again")
        } else if stop.kind == .trickster {
          Text("Fight", tableName: "Session", comment: "Starts a fight with the Trickster")
        } else if stop.status == .active {
          Text("Continue", tableName: "Home", comment: "Continues today's session")
        } else {
          Text("Start", tableName: "Home", comment: "[start-button] Starts today's session")
        }
      }
      .accessibilityValue(Text(verbatim: stop.displayTitle))
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }

  @ViewBuilder
  private var lessonsAction: some View {
    switch next {
    case .preparing(writing: false, _, _, _, _):
      button(.prepare) {
        Text(
          "Get lessons", tableName: "Home",
          comment: "Asks for the next lessons, which aren't written yet")
      }
    case .finished(let finished, _) where finished.offer?.isOneStep == true:
      button(.keepGoing) {
        Text(
          "Keep going", tableName: "Session",
          comment: "Starts the next level of a goal the learner finished.")
      }
    case .finished, .preparing, .study:
      EmptyView()
    }
  }

  private func button<Label: View>(_ action: LearnGoalView.Tap, @ViewBuilder label: () -> Label)
    -> some View
  {
    BusyButton(isBusy: busy == action) {
      tap(action)
    } label: {
      label()
    }
    .disabled(busy != nil && busy != action)
  }
}
