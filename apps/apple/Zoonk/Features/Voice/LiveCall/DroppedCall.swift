import Foundation

/// What the dropped screen shows: why the call can't go on (nil: the connection was lost, the one
/// call that "dropped") and how the learner can call again, if that can work. Ending the call is
/// always there.
struct DroppedCall: Equatable {
  enum Reason: Equatable {
    case microphone
    case refused(LiveCall.Failure)
  }

  enum Retry: Equatable {
    case callAgain, microphone
  }

  let reason: Reason?
  let retry: Retry?
}

extension DroppedCall {
  /// Nil when the screen isn't a dropped call. A call that dropped stays dropped until its reconnect
  /// calls and whatever stops it (`continuing`), so it can still be ended and saved. The microphone
  /// counts only while the reconnect waits on it: typing instead keeps it blocked.
  init?(continuing: Bool, phase: LiveCall.Phase, failure: LiveCall.Failure?, micBlocked: Bool) {
    if continuing, phase == .idle {
      if micBlocked {
        self.init(reason: .microphone, retry: .microphone)
      } else {
        self.init(reason: nil, retry: .callAgain)
      }

      return
    }

    guard phase == .failed, let failure, continuing || failure == .dropped else {
      return nil
    }

    switch failure {
    case .connect, .dropped: self.init(reason: nil, retry: .callAgain)
    case .callInProgress: self.init(reason: .refused(failure), retry: .callAgain)
    // Calls are paused for everyone, so calling again now can't work either.
    case .callsPaused, .ended, .limit, .plusRequired:
      self.init(reason: .refused(failure), retry: nil)
    }
  }

  /// A call the cap stopped can be called again once the cap's day has come: the server decides.
  func retryNow(limit: HelpLimit?, at now: Date) -> Retry? {
    retry ?? (reason == .refused(.limit) && limit?.isOpen(at: now) == true ? .callAgain : nil)
  }
}
