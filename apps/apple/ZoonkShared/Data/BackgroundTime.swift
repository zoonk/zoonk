import UIKit

/// Time iOS gives a save to finish once the app leaves the screen. It's given back when the save
/// ends or when iOS says the time is up, whichever comes first: an app that holds it longer is
/// closed.
@MainActor
final class BackgroundTime {
  private var task = UIBackgroundTaskIdentifier.invalid

  init(_ name: String) {
    task = UIApplication.shared.beginBackgroundTask(withName: name, expirationHandler: end)
  }

  func end() {
    guard task != .invalid else { return }
    UIApplication.shared.endBackgroundTask(task)
    task = .invalid
  }
}
