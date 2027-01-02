import Foundation

/// Two quick touches on Continue answer one screen and press the same place on the next. Only a
/// touch that began right after a touch on the bar moved the screen on is ignored, however late a
/// busy phone delivers it; Back, a keyboard, Switch Control or VoiceOver press always counts.
enum SecondTap {
  static let window = Duration.milliseconds(400)
  /// A press longer than this after its touch arrived came from somewhere else, such as a keyboard.
  static let pressLength = Duration.seconds(2)

  /// A press on a control that came by itself at `arrival`, made before anyone could see it: it was
  /// meant for what was there.
  static func cameUnseen(
    at arrival: ContinuousClock.Instant?, now: ContinuousClock.Instant = .now
  ) -> Bool {
    arrival.map { now - $0 < window } ?? false
  }

  static func isTouchPress(
    receivedAt: ContinuousClock.Instant, at now: ContinuousClock.Instant
  ) -> Bool {
    now - receivedAt < pressLength
  }
}
