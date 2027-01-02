import SwiftUI

/// Whether the App Store has a newer version of the app that this device can install.
@MainActor
protocol StoreUpdate: AnyObject {
  /// False until the store answers, and offline.
  var isOffered: Bool { get }
  func askStore() async
}

extension EnvironmentValues {
  @Entry var storeUpdate: (any StoreUpdate)?
}
