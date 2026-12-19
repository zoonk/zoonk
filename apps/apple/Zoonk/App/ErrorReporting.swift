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
      // As on the web, a request keeps only its origin: a query carries upload credentials and
      // searches, and a path can carry what a learner typed, such as a username being checked.
      options.beforeBreadcrumb = { breadcrumb in
        breadcrumb.setData(value: nil, key: "http.query")
        breadcrumb.setData(value: nil, key: "http.fragment")
        for (key, value) in breadcrumb.data ?? [:] {
          if let text = value as? String { breadcrumb.setData(value: origins(in: text), key: key) }
        }
        return breadcrumb
      }
      options.beforeSendSpan = { span in
        span.removeData(key: "http.query")
        span.removeData(key: "http.fragment")
        for (key, value) in span.data {
          if let text = value as? String { span.setData(value: origins(in: text), key: key) }
        }
        span.spanDescription = span.spanDescription.map { origins(in: $0) }
        return span
      }
      // As on the web, a report names its account by the opaque id alone.
      options.beforeSend = { event in
        event.user = event.user?.userId.map { User(userId: $0) }
        return event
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
        request.reason.map { scope.setExtra(value: $0, key: "failure.reason") }
      }
    }
  }

  /// Each URL in the text cut to its scheme and host.
  static func origins(in text: String) -> String {
    text.replacing(/(https?:\/\/[^\/?#\s]+)\S*/) { String($0.output.1) }
  }

  private static func apiRequests() -> NSRegularExpression {
    let api = NSRegularExpression.escapedPattern(
      for: AppConfiguration.current.apiBaseURL.absoluteString)
    return try! NSRegularExpression(pattern: "^\(api)/")
  }
}

extension View {
  /// Reports name the signed-in account, a guest's included, and none once the learner signs out.
  func reportsAccount() -> some View {
    modifier(ReportsAccount())
  }
}

private struct ReportsAccount: ViewModifier {
  @Environment(SessionStore.self) private var session

  func body(content: Content) -> some View {
    content.onChange(of: session.state.account?.user.id, initial: true) { _, id in
      SentrySDK.setUser(id.map { User(userId: $0) })
    }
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
