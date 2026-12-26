import SwiftUI

/// Main's `reportShownFailure` kinds: the shared piece that showed a learner a failure.
enum ShownFailure: String, Sendable {
  case answers = "answers that didn't go through"
  case change = "a change that didn't save"
  case line = "a failure line"
  case preparationFailed = "something being prepared that failed"
  case preparationNotStarted = "something being prepared that never started"
  case page = "content that didn't load"
  case lesson = "a lesson that didn't open"
  case signIn = "a sign-in that didn't go through"
}

struct ShownFailureReport: Equatable, Sendable {
  let message: String
  let fingerprint: [String]
  /// Main's `failure.route` tag.
  let route: String
  var requests: [FailedRequest] = []

  var request: FailedRequest? {
    requests.count == 1 ? requests.first : nil
  }
}

/// Reports a failure a learner was shown, such as a change that didn't save, which the API may have
/// refused without reporting it. One issue per kind and screen, as main's are, and nothing while the
/// device is offline. Release builds send it (`ErrorReporting.start()`); elsewhere it goes nowhere.
struct ShownFailures: Equatable {
  var screen = FailureScreen.today
  var isOnline: @MainActor @Sendable () -> Bool = { true }
  var failedRequests: @Sendable () -> [FailedRequest] = { [] }
  var send: @MainActor (ShownFailureReport) -> Void = { _ in }

  /// The app sets where reports go once, at launch, so only the screen tells two apart, and the
  /// views that read it update only when it changes.
  static func == (lhs: Self, rhs: Self) -> Bool {
    lhs.screen == rhs.screen
  }

  @MainActor
  func report(_ failure: ShownFailure) {
    guard isOnline() else {
      return
    }

    send(
      ShownFailureReport(
        message: "A learner was shown: \(failure.rawValue)",
        fingerprint: ["shown-failure", failure.rawValue, screen.rawValue],
        route: "/\(screen.rawValue)", requests: failedRequests()))
  }
}

extension EnvironmentValues {
  @Entry var shownFailures = ShownFailures()
}

extension View {
  /// The screen a failure shown in this view is reported on.
  func failureScreen(_ screen: FailureScreen) -> some View {
    transformEnvironment(\.shownFailures) { $0.screen = screen }
  }

  /// Reports `failure` once each time it shows: as this view appears with `isShown`, as `isShown`
  /// turns true, or as the failure on screen changes, such as a retry that was offline and now
  /// fails. A nil failure is one the screen expects, such as a code that isn't right, and is never
  /// reported.
  func reportsShownFailure(_ failure: ShownFailure?, when isShown: Bool = true) -> some View {
    modifier(ShownFailureReporting(failure: failure, isShown: isShown))
  }
}

private struct ShownFailureReporting: ViewModifier {
  @Environment(\.shownFailures) private var shownFailures

  let failure: ShownFailure?
  let isShown: Bool

  private var shown: ShownFailure? { isShown ? failure : nil }

  func body(content: Content) -> some View {
    content
      .onChange(of: shown, initial: true) {
        if let shown {
          shownFailures.report(shown)
        }
      }
  }
}
