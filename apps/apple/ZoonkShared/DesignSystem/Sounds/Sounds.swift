import AVFoundation
import UIKit

enum SoundHaptic: Sendable {
  case heavy, light, rigid, selection, soft, success
}

struct SoundHapticStep: Sendable {
  let at: TimeInterval
  let kind: SoundHaptic
}

/// Main's `playSound`: the same files, each once with its haptic. It plays in the playback category,
/// so the silent switch doesn't mute it and the learner's Sounds setting is its off switch; it mixes
/// with other apps' audio, which keeps playing under it. While the app plays its own audio or
/// listens, the sound is dropped. A sound never overlaps itself.
@MainActor
final class Sounds {
  static let shared = Sounds()

  private let engine = AVAudioEngine()
  private let format = AVAudioFormat(standardFormatWithSampleRate: 44_100, channels: 1)
  private var players: [SoundCue: AVAudioPlayerNode] = [:]
  private var pitches: [SoundCue: AVAudioUnitVarispeed] = [:]
  private var buffers: [SoundCue: AVAudioPCMBuffer] = [:]
  private var playing: Set<SoundCue> = []

  private init() {
    for cue in SoundCue.allCases {
      let player = AVAudioPlayerNode()
      let pitch = AVAudioUnitVarispeed()
      engine.attach(player)
      engine.attach(pitch)
      engine.connect(player, to: pitch, format: format)
      engine.connect(pitch, to: engine.mainMixerNode, format: format)
      players[cue] = player
      pitches[cue] = pitch
    }
  }

  /// `silent` is the learner's Sounds setting turned off: the haptic, which follows the device's own
  /// setting, still plays.
  @discardableResult
  func play(_ cue: SoundCue, silent: Bool = false) -> Task<Void, Never>? {
    let impacts = Self.scheduleHaptics(cue.haptics, impact: Self.feel)
    if !silent {
      playAudio(cue)
    }
    return impacts
  }

  private func playAudio(_ cue: SoundCue) {
    guard !SharedAudioSession.isInUse, !playing.contains(cue),
      let buffer = buffer(for: cue), let player = players[cue]
    else {
      return
    }

    do {
      try AVAudioSession.sharedInstance().setCategory(.playback, options: .mixWithOthers)

      if !engine.isRunning {
        try engine.start()
      }
    } catch {
      return
    }

    playing.insert(cue)
    pitches[cue]?.rate = Float(1 + Double.random(in: -1...1) * cue.variation)
    player.scheduleBuffer(buffer, completionCallbackType: .dataPlayedBack) { [weak self] _ in
      Task { @MainActor in
        self?.finished(cue)
      }
    }
    player.play()
  }

  /// A running engine counts as playing audio, which the background audio mode would keep alive.
  private func finished(_ cue: SoundCue) {
    playing.remove(cue)

    if playing.isEmpty {
      engine.pause()
    }
  }

  private func buffer(for cue: SoundCue) -> AVAudioPCMBuffer? {
    if let buffer = buffers[cue] {
      return buffer
    }

    guard let url = Bundle.main.url(forResource: cue.rawValue, withExtension: "wav"),
      let file = try? AVAudioFile(forReading: url),
      let buffer = AVAudioPCMBuffer(
        pcmFormat: file.processingFormat, frameCapacity: AVAudioFrameCount(file.length)),
      (try? file.read(into: buffer)) != nil
    else {
      return nil
    }

    buffers[cue] = buffer
    return buffer
  }

  static func scheduleHaptics(
    _ steps: [SoundHapticStep], impact: @escaping @MainActor (SoundHaptic) -> Void
  ) -> Task<Void, Never>? {
    for step in steps where step.at == 0 {
      impact(step.kind)
    }

    let delayed = steps.filter { $0.at > 0 }
    guard !delayed.isEmpty else { return nil }

    let clock = ContinuousClock()
    let start = clock.now
    return Task {
      for step in delayed {
        do {
          try await clock.sleep(until: start.advanced(by: .seconds(step.at)))
          try Task.checkCancellation()
          impact(step.kind)
        } catch {
          return
        }
      }
    }
  }

  private static func feel(_ kind: SoundHaptic) {
    switch kind {
    case .heavy: UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
    case .light: UIImpactFeedbackGenerator(style: .light).impactOccurred()
    case .rigid: UIImpactFeedbackGenerator(style: .rigid).impactOccurred()
    case .selection: UISelectionFeedbackGenerator().selectionChanged()
    case .soft: UIImpactFeedbackGenerator(style: .soft).impactOccurred()
    case .success: UINotificationFeedbackGenerator().notificationOccurred(.success)
    }
  }
}
