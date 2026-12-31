import Foundation
import Network
import SentrySwift
import SwiftUI

enum ErrorReporting {
  /// Only the Release Info.plist names a DSN, so Debug builds never report. Returns where the
  /// failures a learner is shown go.
  static func start() -> ShownFailures {
    guard let dsn = Bundle.main.object(forInfoDictionaryKey: "ZoonkSentryDSN") as? String else {
      return ShownFailures()
    }

    SentrySDK.start { options in
      options.dsn = dsn
      // Every device, TestFlight's copy on a Mac and App Review's phones included, keeps Sentry's
      // default, "production".
      if AppVersion.isReleaseTest { options.environment = "release-test" }
      options.tracesSampleRate = 0.1
      options.tracePropagationTargets = [apiRequests()]
      // Sentry's default frame tracking wakes the app for every frame of the display, even on a
      // still screen (https://github.com/getsentry/sentry-cocoa/pull/9541).
      options.experimental.enableUIUpdateLinkFramesTracking = true
      // Android's bar for a hang, instead of Sentry's 2 seconds. A fully blocked hang counts only when
      // its delay reaches this value exactly, so it must be exact in binary: 0.7 rounds below itself.
      options.appHangTimeoutInterval = 0.75
      // `.memoryException` needs the source-built `SentrySPM` product: the prebuilt `Sentry` binary
      // lacks iOS 27's MetricManager. `.hang` stays off because Sentry's hang tracking reports hangs.
      options.experimental.metrickit.enabledDiagnosticReports = [
        .crash, .memoryException, .cpuException, .diskWriteException, .appLaunch,
      ]
      // App Review's phones run Apple's internal iOS, where the app's first launch takes seconds and
      // passkeys have failed at once, probably because they can't reach Apple's copy of our file.
      // Their crashes, their other errors and a hang that ends the app are still real.
      if isAppleInternalSystem() {
        options.beforeSend = { event in
          isRecoveredHang(event) || isUnverifiedPasskey(event) ? nil : event
        }
        options.experimental.metrickit.enabledDiagnosticReports.remove(.appLaunch)
      }
      // The API reports its own failures, and the app reports a refusal it shows (`ShownFailures`).
      // File paths can name a learner's attachment.
      options.enableCaptureFailedRequests = false
      options.enableFileIOTracing = false
      // Query strings carry upload credentials and what learners search for.
      options.beforeBreadcrumb = { breadcrumb in
        breadcrumb.setData(value: nil, key: "http.query")
        breadcrumb.setData(value: nil, key: "http.fragment")
        return breadcrumb
      }
      options.beforeSendSpan = { span in
        span.removeData(key: "http.query")
        span.removeData(key: "http.fragment")
        return span
      }
    }

    return ShownFailures(
      isOnline: { DeviceConnection.shared.online },
      failedRequests: { FailedRequests.shared.take() },
      send: sendShownFailure)
  }

  private static func sendShownFailure(_ report: ShownFailureReport) {
    SentrySDK.capture(message: report.message) { scope in
      scope.setFingerprint(report.fingerprint)
      scope.setLevel(.warning)
      scope.setTag(value: report.route, key: "failure.route")

      // Android's tags. Of several that failed together, any could be behind the failure.
      if report.requests.count > 1 {
        scope.setExtra(value: report.requests.map(\.summary), key: "failure.requests")
      }

      if let request = report.request {
        scope.setTag(value: request.operation, key: "failure.operation")
        request.status.map { scope.setTag(value: String($0), key: "failure.status") }
        request.code.map { scope.setTag(value: $0, key: "failure.code") }
        request.cause.map { scope.setTag(value: $0, key: "failure.cause") }
        request.reason.map { scope.setExtra(value: $0, key: reasonKey) }
      }
    }
  }

  private static let reasonKey = "failure.reason"

  private static func isUnverifiedPasskey(_ event: Event) -> Bool {
    event.extra?[reasonKey] as? String == PasskeyRefusal.unverified
  }

  private static func isRecoveredHang(_ event: Event) -> Bool {
    event.level != .fatal && event.exceptions?.first?.mechanism?.type == "AppHang"
  }

  /// The kernel's version ends like "/DEVELOPMENT_ARM64_T8140" on Apple's internal iOS, and like
  /// "/RELEASE_ARM64_T8140" on the one everyone gets.
  private static func isAppleInternalSystem() -> Bool {
    var size = 0
    sysctlbyname("kern.version", nil, &size, nil, 0)
    var version = [UInt8](repeating: 0, count: size)
    sysctlbyname("kern.version", &version, &size, nil, 0)
    return String(decoding: version, as: UTF8.self).contains("/DEVELOPMENT_")
  }

  private static func apiRequests() -> NSRegularExpression {
    let api = NSRegularExpression.escapedPattern(
      for: AppConfiguration.current.apiBaseURL.absoluteString)
    return try! NSRegularExpression(pattern: "^\(api)/")
  }
}

@MainActor @Observable
final class DeviceConnection {
  static let shared = DeviceConnection()
  private let monitor = NWPathMonitor()
  private(set) var online = true

  private init() {
    monitor.pathUpdateHandler = { [weak self] path in
      let available = path.status == .satisfied
      Task { @MainActor [weak self] in self?.online = available }
    }
    monitor.start(queue: DispatchQueue(label: "com.zoonk.connection", qos: .utility))
  }
}

private struct Reconnect: ViewModifier {
  @Environment(\.scenePhase) private var phase
  let retry: () -> Void

  func body(content: Content) -> some View {
    content.onChange(of: DeviceConnection.shared.online) { _, online in
      if online, phase == .active { retry() }
    }
  }
}

extension View {
  func onReconnect(_ retry: @escaping () -> Void) -> some View {
    modifier(Reconnect(retry: retry))
  }
}
