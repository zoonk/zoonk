import AVFoundation
import Observation

/// One recording, read from the school when it's first played and kept only while its tile is there.
@MainActor
@Observable
final class PlayedVoice {
  enum State {
    case failed, idle, loading, playing
  }

  private(set) var state = State.idle

  @ObservationIgnored private var player: AVAudioPlayer?
  @ObservationIgnored private var playing: Task<Void, Never>?

  /// How far it is, from 0 to 1. Not observed: whoever shows it reads it on a timeline.
  var share: Double {
    guard let player, player.duration > 0 else { return 0 }
    return player.currentTime / player.duration
  }

  func toggle(_ read: @escaping @MainActor () async throws -> Data) {
    guard state != .playing, state != .loading else {
      stop()
      return
    }

    playing = Task {
      do {
        let player = try await ready(read)
        try AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
        try SharedAudioSession.activate(for: self)
        guard player.play() else { throw APIError.unavailable }
        state = .playing
        while player.isPlaying { try await Task.sleep(for: .milliseconds(100)) }
        finish(.idle)
      } catch {
        if !Task.isCancelled { finish(.failed) }
      }
    }
  }

  func stop() {
    playing?.cancel()
    player?.stop()
    player?.currentTime = 0
    finish(.idle)
  }

  private func ready(_ read: () async throws -> Data) async throws -> AVAudioPlayer {
    if let player { return player }
    state = .loading
    let data = try await read()
    try Task.checkCancellation()
    let made = try AVAudioPlayer(data: data)
    player = made
    return made
  }

  private func finish(_ next: State) {
    playing = nil
    state = next
    SharedAudioSession.release(for: self)
  }
}
