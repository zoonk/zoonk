import SwiftUI

struct WaitHolding {
  let moveOn: () -> Void
}

enum WaitStage {
  /// The wait; `holding` once what it waited for got ready while the learner was here.
  case waiting(holding: WaitHolding?)
  case ready
}

/// Nothing moves on by itself: once what a wait waits for is ready, the learner stays until they
/// press the bar, so a lesson to try or a press on its way is never pulled from under them. Ready
/// as the wait opens, it shows at once, as it does for a learner who already asked for it to open
/// (`holds` false), such as a test they started.
struct WaitHold<Content: View>: View {
  let isReady: Bool
  var holds = true
  /// Said when the wait starts holding, without moving focus. Nil for a screen that says it's ready
  /// itself.
  let announcement: LocalizedStringResource?
  let onMoveOn: () -> Void
  /// One view for every stage keeps a screen that stays (the session) from being rebuilt.
  @ViewBuilder let content: (WaitStage) -> Content

  @State private var stage: Stage
  @State private var heldAt: ContinuousClock.Instant?

  private enum Stage {
    case waiting
    case holding
    case done
  }

  init(
    isReady: Bool,
    holds: Bool = true,
    announcement: LocalizedStringResource?,
    @ViewBuilder content: @escaping (WaitStage) -> Content,
    onMoveOn: @escaping () -> Void = {}
  ) {
    self.isReady = isReady
    self.holds = holds
    self.announcement = announcement
    self.onMoveOn = onMoveOn
    self.content = content
    _stage = State(initialValue: isReady ? .done : .waiting)
  }

  var body: some View {
    content(shown)
      .onChange(of: isReady) { _, isReady in
        if isReady {
          hold()
        } else {
          stage = .waiting
        }
      }
  }

  private var shown: WaitStage {
    switch stage {
    // Ready shows only once it is: a wait that comes back shows at once.
    case .done where isReady: .ready
    case .holding:
      .waiting(
        holding: WaitHolding {
          if !SecondTap.cameUnseen(at: heldAt) { moveOn() }
        })
    case .waiting, .done: .waiting(holding: nil)
    }
  }

  private func hold() {
    guard stage == .waiting else {
      return
    }

    guard holds else {
      moveOn()
      return
    }

    stage = .holding
    heldAt = .now

    if let announcement {
      announcePolitely(String(localized: announcement))
    }
  }

  private func moveOn() {
    stage = .done
    onMoveOn()
  }
}
