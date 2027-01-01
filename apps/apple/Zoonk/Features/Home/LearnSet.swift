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
      HeldCoverActions(limit: limit)
        .disabled(busy != nil)
    } else {
      if busy == .skip || (stop.canSkip && (offersSkip(stop) || failed)) {
        button(.skip) {
          if stop.canSkipTopic == true {
            Text(
              "Skip topic", tableName: "Home",
              comment:
                "Button beside Start on a lesson whose whole topic the learner has already shown they know: it takes all the topic's lessons off their plan."
            )
          } else {
            Text(
              "Skip", tableName: "Home",
              comment:
                "Leaves out a long task, such as a mock exam, and goes on to the next lessons."
            )
          }
        }
        .buttonStyle(.outline)
      }

      button(.main) {
        if stop.kind == .trickster {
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

  /// What takes a while, what the learner may not want now, and a topic they've shown they know.
  private func offersSkip(_ stop: GoalStop) -> Bool {
    stop.isLongTask || stop.kind == .review || stop.canSkipTopic == true
  }

  @ViewBuilder
  private var lessonsAction: some View {
    switch next {
    case .preparing(let writing, _, _, _, _):
      button(.prepare, isBusy: writing) {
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
    case .finished, .study:
      EmptyView()
    }
  }

  private func button<Label: View>(
    _ action: LearnGoalView.Tap, isBusy: Bool = false, @ViewBuilder label: () -> Label
  ) -> some View {
    BusyButton(isBusy: isBusy || busy == action) {
      tap(action)
    } label: {
      label()
    }
    .disabled(busy != nil && busy != action)
  }
}

/// Main's `HeldCover` buttons: the way on from what a limit holds, under its picture, with "Log in"
/// beside it for a guest who may already have an account.
struct HeldCoverActions: View {
  let limit: HelpLimit

  var body: some View {
    if limit.needsAccount {
      LogInButton()
        .buttonStyle(.outline)
    }

    LimitWayOn(limit: limit)
      // main-action-in-page -- The way on sits under the picture of what's held.
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
  }
}
