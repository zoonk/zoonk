import AVFoundation
import Observation
import SwiftUI

/// Reads a school's words aloud, or plays what somebody said. The phone's own voice comes first:
/// it's there at once, costs nothing, says a child's name and sends it nowhere. A recording is for a
/// language the phone doesn't speak. What's played is kept in memory alone: nobody else should find
/// it on this phone.
@MainActor
@Observable
final class Aloud {
  enum State {
    case failed, idle, loading, playing
  }

  /// One thing is heard at a time, whichever button started it.
  private static weak var heard: Aloud?

  private(set) var state = State.idle
  @ObservationIgnored private var speech: AVSpeechSynthesizer?
  @ObservationIgnored private var player: AVAudioPlayer?
  @ObservationIgnored private var end: PlaybackEnd?
  @ObservationIgnored private var work: Task<Void, Never>?

  var isOn: Bool { state == .loading || state == .playing }

  func read(_ lines: [String], language: String, recording: (() async -> Data?)? = nil) {
    start {
      if let voice = await Self.voice(for: language) {
        return try await self.say(lines.filter { !$0.isEmpty }, voice: voice)
      }

      guard let data = await recording?() else { throw APIError.unavailable }
      try await self.play(data)
    }
  }

  func play(_ recording: @escaping () async -> Data?) {
    start {
      guard let data = await recording() else { throw APIError.unavailable }
      try await self.play(data)
    }
  }

  func stop() {
    work?.cancel()
    work = nil
    speech?.stopSpeaking(at: .immediate)
    player?.stop()
    player = nil
    end?.finish(CancellationError())
    end = nil
    state = .idle
    SharedAudioSession.release(for: self)
  }

  private func start(_ sound: @escaping () async throws -> Void) {
    Self.heard?.stop()
    Self.heard = self
    state = .loading

    work = Task {
      do {
        try await sound()
        guard !Task.isCancelled else { return }
        stop()
      } catch {
        guard !Task.isCancelled else { return }
        stop()
        state = .failed
      }
    }
  }

  private func say(_ lines: [String], voice: AVSpeechSynthesisVoice) async throws {
    guard !lines.isEmpty else { return }
    let speech = speech ?? AVSpeechSynthesizer()
    self.speech = speech

    try await untilItEnds(of: lines.count) { end in
      speech.delegate = end

      for line in lines {
        let said = AVSpeechUtterance(string: line)
        said.voice = voice
        speech.speak(said)
      }

      return true
    }
  }

  private func play(_ data: Data) async throws {
    let player = try AVAudioPlayer(data: data)
    self.player = player

    try await untilItEnds(of: 1) { end in
      player.delegate = end
      return player.play()
    }
  }

  private func untilItEnds(of pieces: Int, _ begin: (PlaybackEnd) -> Bool) async throws {
    try Task.checkCancellation()
    try AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
    try SharedAudioSession.activate(for: self)

    try await withCheckedThrowingContinuation { continuation in
      let end = PlaybackEnd(pieces: pieces, continuation)
      self.end = end

      if begin(end) {
        state = .playing
      } else {
        end.finish(APIError.unavailable)
      }
    }
  }

  /// The best one on this phone, as its person set it up where they did. Listing them waits for the
  /// system, so it's off the main thread.
  private static func voice(for language: String) async -> AVSpeechSynthesisVoice? {
    let wanted = Locale.Language(identifier: language).languageCode?.identifier ?? language
    let own = Locale.preferredLanguages

    let id = await Task.detached {
      AVSpeechSynthesisVoice.speechVoices()
        .filter {
          Locale.Language(identifier: $0.language).languageCode?.identifier == wanted
            && $0.voiceTraits.isDisjoint(with: [.isNoveltyVoice, .isPersonalVoice])
        }
        .max {
          (own.contains($0.language) ? 1 : 0, $0.quality.rawValue)
            < (own.contains($1.language) ? 1 : 0, $1.quality.rawValue)
        }?.identifier
    }.value

    return id.flatMap(AVSpeechSynthesisVoice.init)
  }
}

/// The synthesizer and the player both report their end to an `NSObject`. A call or Siri ends it as
/// a stop does.
@MainActor
private final class PlaybackEnd: NSObject, AVSpeechSynthesizerDelegate, AVAudioPlayerDelegate {
  private var left: Int
  private var continuation: CheckedContinuation<Void, any Error>?
  private var interruption: (any NSObjectProtocol)?

  init(pieces: Int, _ continuation: CheckedContinuation<Void, any Error>) {
    left = pieces
    self.continuation = continuation
    super.init()
    interruption = NotificationCenter.default.addObserver(
      forName: AVAudioSession.interruptionNotification, object: AVAudioSession.sharedInstance(),
      queue: .main
    ) { [weak self] note in
      let type = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
      guard type == AVAudioSession.InterruptionType.began.rawValue else { return }
      MainActor.assumeIsolated { self?.finish(nil) }
    }
  }

  func finish(_ error: (any Error)?) {
    guard let continuation else { return }
    self.continuation = nil
    interruption.map(NotificationCenter.default.removeObserver)
    interruption = nil

    if let error {
      continuation.resume(throwing: error)
    } else {
      continuation.resume()
    }
  }

  private func ended() {
    left -= 1
    if left == 0 { finish(nil) }
  }

  nonisolated func speechSynthesizer(
    _ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance
  ) {
    Task { @MainActor in ended() }
  }

  nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
    Task { @MainActor in finish(flag ? nil : APIError.unavailable) }
  }

  nonisolated func audioPlayerDecodeErrorDidOccur(_ player: AVAudioPlayer, error: (any Error)?) {
    Task { @MainActor in finish(APIError.unavailable) }
  }
}

/// Hears a message or a report, for someone who reads slowly, or whose eyes are on the road.
struct ReadAloudButton: View {
  let language: String
  let lines: [String]
  var recording: (() async -> Data?)?

  @State private var aloud = Aloud()

  var body: some View {
    BusyButton(isBusy: false) {
      if aloud.isOn {
        aloud.stop()
      } else {
        aloud.read(lines, language: language, recording: recording)
      }
    } label: {
      Image(systemName: symbol)
        .imageScale(.large)
        // It can be stopped before it starts, so it's never a busy button.
        .coveredBySpinner(aloud.state == .loading)
    }
    .buttonStyle(.outline.round)
    .controlSize(.extraLarge)
    .accessibilityLabel(
      aloud.isOn
        ? Text("Stop", tableName: "Family")
        : Text("Listen", tableName: "Family", comment: "[play-sound] A button that plays a sound")
    )
    .announcesAlert(
      aloud.state == .failed
        ? String(localized: "This device can’t read it aloud", table: "Family") : nil
    )
    .onDisappear { aloud.stop() }
  }

  private var symbol: String {
    switch aloud.state {
    case .failed: "speaker.slash"
    case .idle, .loading: "speaker.wave.2"
    case .playing: "stop.fill"
    }
  }
}

/// What somebody said, fetched only when somebody wants to hear it.
struct SaidAloudButton: View {
  let fetch: () async -> Data?

  @State private var aloud = Aloud()

  var body: some View {
    Button {
      if aloud.isOn { aloud.stop() } else { aloud.play(fetch) }
    } label: {
      Label {
        if aloud.state == .failed {
          Text("That didn’t play. Try again.", tableName: "Messages")
        } else {
          Text(
            "Their voice", tableName: "Messages",
            comment: "On a button that plays what a family said aloud.")
        }
      } icon: {
        Image(systemName: symbol).coveredBySpinner(aloud.state == .loading)
      }
    }
    .buttonStyle(.outline)
    .controlSize(.small)
    .accessibilityAddTraits(aloud.isOn ? .isSelected : [])
    .onDisappear { aloud.stop() }
  }

  private var symbol: String {
    switch aloud.state {
    case .failed: "arrow.counterclockwise"
    case .idle, .loading: "speaker.wave.2"
    case .playing: "stop.fill"
    }
  }
}
