import Foundation

/// Two quick touches on Continue answer one screen and press the same place on the next. Only a
/// touch that began right after a touch on the bar moved the screen on is ignored, however late a
/// busy phone delivers it; Back, a keyboard, Switch Control or VoiceOver press always counts.
enum SecondTap {
  static let window = Duration.milliseconds(400)
  /// A press longer than this after its touch arrived came from somewhere else, such as a keyboard.
  static let pressLength = Duration.seconds(2)

  static func isTouchPress(
    receivedAt: ContinuousClock.Instant?, at now: ContinuousClock.Instant
  ) -> Bool {
    guard let receivedAt else {
      return false
    }

    return now - receivedAt < pressLength
  }
}
