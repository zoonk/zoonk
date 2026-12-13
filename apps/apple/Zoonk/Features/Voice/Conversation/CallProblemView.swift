import SwiftUI
import UIKit

/// What the learner chose on a call's problem screen or the dropped one.
enum CallProblemAction {
  case retry
  case takeover
  case type
  case end
  case back
}

/// One title and what to do, never the learner's fault.
struct CallProblemView: View {
  enum Problem: Equatable {
    case call(LiveCall.Failure, HelpLimit?)
    /// Saving found the call already ended, or taken over by another call.
    case saveEnded(takenOver: Bool)
  }

  let problem: Problem
  let onAction: (CallProblemAction) -> Void

  var body: some View {
    OpeningClock(availableAt: limit?.availableAt) { now in
      // Once a limit's day comes its words change, and keep the room they had.
      GateScreen(title: title(now), symbol: symbol, held: limit?.isOpen(at: now) == false) {
        description(now)
      }
      .bottomBar {
        actions(now)
          .buttonStyle(.mainAction)
      }
    }
    .lonePage()
  }

  private var limit: HelpLimit? {
    if case .call(_, let limit) = problem {
      return limit
    }

    return nil
  }

  private var symbol: String {
    switch problem {
    case .call(let failure, _): CallRefusal.symbol(failure)
    case .saveEnded: CallRefusal.symbol(.ended)
    }
  }

  private func title(_ now: Date) -> Text? {
    switch problem {
    case .saveEnded: CallRefusal.title(.ended, limit: nil)
    case .call(let failure, let limit): CallRefusal.title(failure, limit: limit, now: now)
    }
  }

  private func description(_ now: Date) -> Text? {
    switch problem {
    case .saveEnded(takenOver: true):
      Text(
        "It ended when you started another call.", tableName: "Voice")
    case .saveEnded:
      CallRefusal.text(.ended, limit: nil)
    case .call(let failure, let limit):
      CallRefusal.text(failure, limit: limit, now: now)
    }
  }

  /// The screen's one way on, in its bottom bar; a gate's is "Subscribe" and the close button
  /// leaves. Once the cap's day has come, calling again asks the server.
  @ViewBuilder
  private func actions(_ now: Date) -> some View {
    switch problem {
    case .call(.callInProgress, _):
      Button {
        onAction(.takeover)
      } label: {
        CallRefusal.takeover
      }
    case .call(.connect, _), .call(.plusRequired, _),
      .call(.limit, _) where limit?.isOpen(at: now) == true:
      Button {
        onAction(.retry)
      } label: {
        Text("Try again", tableName: "Voice", comment: "Calls again")
      }
    case .call(.limit, let limit?) where limit.needsAccount || limit.offersSubscription:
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
  @Environment(\.openURL) private var openURL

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
    case .plusRequired:
      lock.title
    case .callInProgress:
      CallRefusal.title(.callInProgress, limit: nil)
    case .callsPaused:
      CallRefusal.title(.callsPaused, limit: nil)
    case .ended:
      CallRefusal.title(.ended, limit: nil)
    case .limit:
      if limit?.isOpen(at: now) == true {
        Text("The call dropped", tableName: "Voice")
      } else {
        CallRefusal.title(.limit, limit: limit, now: now)
      }
    }
  }

  private var symbol: String {
    switch dropped.reason {
    case nil: CallRefusal.symbol(.dropped)
    case .microphone: "mic.slash"
    case .plusRequired: CallRefusal.symbol(.plusRequired)
    case .callInProgress: CallRefusal.symbol(.callInProgress)
    case .callsPaused: CallRefusal.symbol(.callsPaused)
    case .ended: CallRefusal.symbol(.ended)
    case .limit: CallRefusal.symbol(.limit)
    }
  }

  private func reason(_ now: Date) -> Text? {
    switch dropped.reason {
    case nil:
      Text(
        "Call again, or end the call to get feedback on what you said.", tableName: "Voice")
    case .microphone:
      CallMicrophoneOff.text(name: name)
    case .plusRequired:
      lock.line
    case .callInProgress:
      CallRefusal.text(.callInProgress, limit: nil)
    case .callsPaused:
      CallRefusal.text(.callsPaused, limit: nil)
    case .ended:
      CallRefusal.text(.ended, limit: nil)
    case .limit:
      CallRefusal.text(.limit, limit: limit, now: now)
    }
  }

  @ViewBuilder
  private func actions(_ now: Date) -> some View {
    switch dropped.retryNow(limit: limit, at: now) {
    case .callAgain:
      endButton

      callAgainButton
    case .takeover:
      endButton

      CallMainButton {
        onAction(.takeover)
      } label: {
        CallRefusal.takeover
      }
    case .microphone:
      endButton

      Button {
        if let url = URL(string: UIApplication.openSettingsURLString) {
          openURL(url)
        }
      } label: {
        Text(
          "Open Settings", tableName: "Voice",
          comment:
            "[system-settings] Opens the app's page in iOS Settings to manage microphone access.")
      }
      .buttonStyle(.outline)

      CallMainButton {
        onAction(.type)
      } label: {
        Text("Type instead", tableName: "Voice")
      }
    case nil where dropped.reason == .limit:
      endButton

      // The limit's way on holds Call again's place until its day comes, then Call again takes it.
      if let limit, limit.needsAccount || limit.offersSubscription {
        LimitWayOn(limit: limit)
          .buttonStyle(.mainAction)
          .controlSize(.large)
      }
    case nil:
      if dropped.reason == .plusRequired {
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
  static func title(_ failure: LiveCall.Failure, limit: HelpLimit?, now: Date = .now) -> Text? {
    switch failure {
    case .ended:
      Text("This call has ended", tableName: "Voice")
    case .callsPaused:
      Text("Calls are paused", tableName: "Voice")
    case .callInProgress:
      Text("You're in another call", tableName: "Voice")
    case .limit:
      (limit ?? .limitReached(period: .day, tier: .plus)).words(.callTime, now: now).title
        .map(Text.init)
    case .connect, .dropped, .plusRequired:
      Text("The call didn't connect", tableName: "Voice")
    }
  }

  static func text(_ failure: LiveCall.Failure, limit: HelpLimit?, now: Date = .now) -> Text? {
    switch failure {
    case .ended:
      Text("Start a new call to keep practicing.", tableName: "Voice")
    case .callsPaused:
      Text(
        "It's the same for everyone right now. Try again later.", tableName: "Voice",
        comment:
          "Under the title \"Calls are paused\": the pause applies to every learner, not only this one."
      )
    case .callInProgress:
      Text(
        "That call is open in another tab or on another device. Starting this one ends it without feedback.",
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

  static var takeover: Text {
    Text(
      "Start here", tableName: "Voice",
      comment: "Starts this call on this device and ends it in the other tab or device.")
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
