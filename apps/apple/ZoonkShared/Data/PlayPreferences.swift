import SwiftUI

/// How the person playing likes sounds and holds an instrument, wherever their app keeps it.
@MainActor
final class PlayPreferences {
  /// What a screen that follows them loads.
  let resources: [any CachedResource]
  let soundsEnabled: () -> Bool?
  let leftHanded: () -> Bool?
  let saveLeftHanded: (Bool) async -> Void

  init(
    resources: [any CachedResource], soundsEnabled: @escaping () -> Bool?,
    leftHanded: @escaping () -> Bool?, saveLeftHanded: @escaping (Bool) async -> Void
  ) {
    self.resources = resources
    self.soundsEnabled = soundsEnabled
    self.leftHanded = leftHanded
    self.saveLeftHanded = saveLeftHanded
  }
}

extension EnvironmentValues {
  @Entry var playPreferences: PlayPreferences?
}
