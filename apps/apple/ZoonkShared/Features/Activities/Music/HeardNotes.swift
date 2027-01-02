import SwiftUI

extension MusicSound {
  /// How long a note or a chord is left to ring before anything is said about it.
  private static let ring = 1.0

  /// How long a sound lasts until its last note has rung.
  static func time(_ sounds: [MusicSound]) -> Double {
    (sounds.map(\.at).max() ?? 0) + ring
  }
}

/// The notes heard so far, so each lights as it sounds.
@MainActor
@Observable
final class HeardNotes {
  private(set) var count = 0
  private(set) var isPlaying = false
  /// They heard it to its end at least once since it last started.
  private(set) var isDone = false
  @ObservationIgnored private var task: Task<Void, Never>?

  /// A play goes to its end with the notes it started with.
  func start(_ sounds: [MusicSound]) {
    stop()
    count = 0
    isPlaying = true
    isDone = false

    task = Task { [weak self] in
      var now = 0.0

      for (index, sound) in sounds.enumerated() {
        guard (try? await Task.sleep(for: .seconds(sound.at - now))) != nil else { return }
        now = sound.at
        self?.count = index + 1
      }

      let end = MusicSound.time(sounds)
      guard (try? await Task.sleep(for: .seconds(end - now))) != nil else { return }
      self?.isPlaying = false
      self?.isDone = true
    }
  }

  func stop() {
    task?.cancel()
    task = nil
    isPlaying = false
  }
}

extension ToolInBar.Action {
  /// The sound the screen is about, as its main action.
  static func listen(isBusy: Bool = false) -> Self {
    .init(
      title: LocalizedStringResource(
        "Listen", table: "ActivitiesMusic",
        comment:
          "[play-sound] Button that plays the sound, tune or rhythm the lesson's screen is about"),
      plays: true, isBusy: isBusy)
  }
}
