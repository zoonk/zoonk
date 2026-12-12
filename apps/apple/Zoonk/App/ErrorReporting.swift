import Foundation
import Network
import SentrySwift
import os

enum ErrorReporting {
  /// Only the Release Info.plist names a DSN, so Debug builds never report. Returns where the
  /// failures a learner is shown go.
  static func start() -> ShownFailures {
    guard let dsn = Bundle.main.object(forInfoDictionaryKey: "ZoonkSentryDSN") as? String else {
      return ShownFailures()
    }

    SentrySDK.start { options in
      options.dsn = dsn
      options.tracesSampleRate = 0.1
      options.tracePropagationTargets = [apiRequests()]
      // Sentry's default frame tracking wakes the app for every frame of the display, even on a
      // still screen (https://github.com/getsentry/sentry-cocoa/pull/9541).
      options.experimental.enableUIUpdateLinkFramesTracking = true
      // `.memoryException` needs the source-built `SentrySPM` product: the prebuilt `Sentry` binary
      // lacks iOS 27's MetricManager. `.hang` stays off because Sentry's hang tracking reports hangs.
      options.experimental.metrickit.enabledDiagnosticReports = [
        .crash, .memoryException, .cpuException, .diskWriteException, .appLaunch,
      ]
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

    return ShownFailures(isOnline: connection(), send: sendShownFailure)
  }

  private static func sendShownFailure(_ report: ShownFailureReport) {
    SentrySDK.capture(message: report.message) { scope in
      scope.setFingerprint(report.fingerprint)
      scope.setLevel(.warning)
      scope.setTag(value: report.route, key: "failure.route")
    }
  }

  /// Whether the device has a way to the network, as main's `navigator.onLine`.
  private static func connection() -> @Sendable () -> Bool {
    let isOnline = OSAllocatedUnfairLock(initialState: true)
    let monitor = NWPathMonitor()
    monitor.pathUpdateHandler = { path in
      isOnline.withLock { $0 = path.status == .satisfied }
    }
    monitor.start(queue: DispatchQueue(label: "com.zoonk.connection", qos: .utility))

    return {
      withExtendedLifetime(monitor) {
        isOnline.withLock { $0 }
      }
    }
  }

  private static func apiRequests() -> NSRegularExpression {
    let api = NSRegularExpression.escapedPattern(
      for: AppConfiguration.current.apiBaseURL.absoluteString)
    return try! NSRegularExpression(pattern: "^\(api)/")
  }
}
