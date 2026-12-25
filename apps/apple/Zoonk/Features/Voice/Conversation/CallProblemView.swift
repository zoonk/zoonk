import SwiftUI

/// What the learner chose on a call's problem screen or the dropped one.
enum CallProblemAction {
  case retry
  case type
  case end
  case back
}

/// One title and what to do, never the learner's fault.
struct CallProblemView: View {
  let failure: LiveCall.Failure
  let limit: HelpLimit?
  let onAction: (CallProblemAction) -> Void

  var body: some View {
    OpeningClock(availableAt: limit?.availableAt) { now in
      // Once a limit's day comes its words change, and keep the room they had.
      GateScreen(
        title: CallRefusal.title(failure, limit: limit, now: now),
        symbol: CallRefusal.symbol(failure), held: limit?.isOpen(at: now) == false
      ) {
        CallRefusal.text(failure, limit: limit, now: now)
      }
      .bottomBar {
        actions(now)
          .buttonStyle(.mainAction)
      }
    }
    .lonePage()
  }

  /// The screen's one way on, in its bottom bar; a gate's is "Subscribe" and the close button
  /// leaves. Once the cap's day has come, calling again asks the server.
  @ViewBuilder
  private func actions(_ now: Date) -> some View {
    switch (failure, limit) {
    case (.callInProgress, _), (.connect, _), (.plusRequired, _),
      (.limit, _) where limit?.isOpen(at: now) == true:
      Button {
        onAction(.retry)
      } label: {
        Text("Try again", tableName: "Voice", comment: "Calls again")
      }
    case (.limit, let limit?) where limit.needsAccount || limit.offersSubscription:
      LimitLogIn(limit: limit)
      LimitWayOn(limit: limit)
    default:
      Button {
        onAction(.back)
      } label: {
        Text("Back", tableName: "Voice")
      }
    }
  }
}

/// A call that dropped can always be ended and saved, and called again when that can work.
struct DroppedCallView: View {
  let dropped: DroppedCall
  let limit: HelpLimit?
  /// Whom the learner talks with, for the microphone's explanation.
  let name: String
  var lock = CallLock.planned
  let onAction: (CallProblemAction) -> Void

  var body: some View {
    OpeningClock(availableAt: limit?.availableAt) { now in
      // A limit's words change when its day comes, in the room they had.
      GateScreen(title: title(now), symbol: symbol, held: limit?.isOpen(at: now) == false) {
        reason(now)
      }
      .bottomBar {
        actions(now)
      }
    }
    .lonePage()
  }

  /// What stopped the call, one title: only a lost connection is a call that dropped. Once the
  /// cap's day has come, it says the call time is back.
  private func title(_ now: Date) -> Text? {
    switch dropped.reason {
    case nil:
      Text("The call dropped", tableName: "Voice")
    case .microphone:
      CallMicrophoneOff.title
    case .refused(.plusRequired):
      lock.title
    case .refused(let failure):
      CallRefusal.title(failure, limit: limit, now: now)
    }
  }

  private var symbol: String {
    switch dropped.reason {
    case nil: CallRefusal.symbol(.dropped)
    case .microphone: "mic.slash"
    case .refused(let failure): CallRefusal.symbol(failure)
    }
  }

  private func reason(_ now: Date) -> Text? {
    switch dropped.reason {
    case nil:
      Text(
        "Call again, or end the call to get feedback on what you said.", tableName: "Voice")
    case .microphone:
      CallMicrophoneOff.text(name: name)
    case .refused(.plusRequired):
      lock.line
    case .refused(let failure):
      CallRefusal.text(failure, limit: limit, now: now)
    }
  }

  @ViewBuilder
  private func actions(_ now: Date) -> some View {
    switch dropped.retryNow(limit: limit, at: now) {
    case .callAgain:
      endButton

      callAgainButton
    case .microphone:
      endButton

      CallMicrophoneOff { onAction(.type) }
    case nil where dropped.reason == .refused(.limit):
      endButton

      // The limit's way on holds Call again's place until its day comes, then Call again takes it.
      if let limit, limit.needsAccount || limit.offersSubscription {
        LimitWayOn(limit: limit)
          .buttonStyle(.mainAction)
          .controlSize(.large)
      }
    case nil:
      if dropped.reason == .refused(.plusRequired) {
        SubscribeButton()
          .buttonStyle(.outline)
      }

      CallMainButton {
        onAction(.end)
      } label: {
        endLabel
      }
    }
  }

  private var callAgainButton: some View {
    CallMainButton {
      onAction(.retry)
    } label: {
      Text("Call again", tableName: "Voice")
    }
  }

  private var endButton: some View {
    Button(role: .destructive) {
      onAction(.end)
    } label: {
      endLabel
    }
    .buttonStyle(.outline)
  }

  private var endLabel: Text {
    Text(
      "Leave call", tableName: "Voice", comment: "Ends a disconnected call and saves what was said")
  }
}

/// Each refusal's words, on its own screen or as why a dropped call can't go on.
private enum CallRefusal {
  /// For a limit whose day has come, that the call time is back.
  static func title(_ failure: LiveCall.Failure, limit: HelpLimit?, now: Date) -> Text? {
    switch failure {
    case .ended:
      Text("This call has ended", tableName: "Voice")
    case .callsPaused:
      Text("Calls are paused", tableName: "Voice")
    case .callInProgress:
      Text("You’re in another call", tableName: "Voice")
    case .limit:
      (limit ?? .limitReached(period: .day, tier: .plus)).words(.callTime, now: now).title
        .map(Text.init)
    case .connect, .dropped, .plusRequired:
      Text("The call didn’t connect", tableName: "Voice")
    }
  }

  static func text(_ failure: LiveCall.Failure, limit: HelpLimit?, now: Date) -> Text? {
    switch failure {
    case .ended:
      Text("Start a new call to keep practicing.", tableName: "Voice")
    case .callsPaused:
      Text(
        "It’s the same for everyone right now. Try again later.", tableName: "Voice",
        comment:
          "Under the title \"Calls are paused\": the pause applies to every learner, not only this one."
      )
    case .callInProgress:
      Text(
        "It’s open in another tab or on another device. End it there first.",
        tableName: "Voice")
    case .limit:
      limit?.words(.callTime, now: now).line.map(Text.init)
    case .connect, .dropped, .plusRequired:
      Text(
        "This happens sometimes. Try again in a moment.", tableName: "Voice")
    }
  }

  static func symbol(_ failure: LiveCall.Failure) -> String {
    switch failure {
    case .limit: "clock"
    case .callsPaused: "pause.circle"
    case .callInProgress: "phone.connection"
    case .connect, .dropped, .ended, .plusRequired: "phone.down"
    }
  }
}

private struct CallMainButton<Title: View>: View {
  let action: () -> Void
  @ViewBuilder let label: Title

  var body: some View {
    Button(action: action) {
      label
    }
    .buttonStyle(.mainAction)
    .controlSize(.large)
  }
}
