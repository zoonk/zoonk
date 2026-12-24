import Foundation
import Observation

/// The moment, so what depends on it, such as the class on now, changes by itself while a page is
/// open.
@MainActor
@Observable
final class SchoolClock {
  private(set) var now: Date
  private let isStopped: Bool

  /// A test's day stands still at the moment its answers were recorded.
  init(stoppedAt moment: Date? = nil) {
    now = moment ?? .now
    isStopped = moment != nil
  }

  func run() async {
    while !isStopped, !Task.isCancelled {
      now = .now
      try? await Task.sleep(for: .seconds(20))
    }
  }
}
