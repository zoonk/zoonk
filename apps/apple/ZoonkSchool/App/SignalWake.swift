import Foundation

/// Wakes the app in the background once the device has a signal, closed or after a restart too, so
/// what waits is sent. The system carries one small request by itself, however long that takes, and
/// tells the app when it arrives: its answer says nothing.
@MainActor
final class SignalWake {
  nonisolated static let identifier = "com.zoonk.schools.signal"
  /// One the school can't answer doesn't open the app again and again.
  private static let apart: TimeInterval = 60
  /// As long as `KeptThings` keeps anything.
  private static let waits: TimeInterval = 2 * 24 * 60 * 60

  private let url: URL
  private let session: URLSession
  private var last: Task<Void, Never>?

  /// The system opens or resumes an app it stopped (`backgroundTask`). One that's still going, such as
  /// one just left, hears `whenBack` alone.
  init(asking server: URL, whenBack: @escaping @Sendable () async -> Void) {
    url = server.appending(path: "robots.txt")
    let configuration = URLSessionConfiguration.background(withIdentifier: Self.identifier)
    configuration.timeoutIntervalForResource = Self.waits
    session = URLSession(
      configuration: configuration, delegate: Arrival(whenBack), delegateQueue: nil)
  }

  func follow(isWaiting: Bool) {
    last = Task { [last, session, url] in
      await last?.value
      let asked = await session.allTasks

      if !isWaiting {
        for request in asked { request.cancel() }
      } else if asked.isEmpty {
        let request = session.downloadTask(with: url)
        request.earliestBeginDate = Date(timeIntervalSinceNow: Self.apart)
        request.resume()
      }
    }
  }
}

private final class Arrival: NSObject, URLSessionDownloadDelegate {
  private let whenBack: @Sendable () async -> Void

  init(_ whenBack: @escaping @Sendable () async -> Void) {
    self.whenBack = whenBack
  }

  func urlSession(
    _ session: URLSession, downloadTask: URLSessionDownloadTask, didFinishDownloadingTo file: URL
  ) {
    Task { [whenBack] in await whenBack() }
  }
}
