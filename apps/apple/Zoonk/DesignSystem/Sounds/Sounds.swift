import AVFoundation
import UIKit

enum SoundHaptic: Sendable {
  case heavy, light, rigid, selection, soft, success
}

struct SoundHapticStep: Sendable {
  let at: TimeInterval
  let kind: SoundHaptic
}

/// Main's `playSound`: the same files, each once with its haptic. It plays in the ambient category,
/// so the silent switch mutes it and other apps' audio keeps playing under it; while the app plays
/// its own audio or listens, the sound is dropped. A sound never overlaps itself.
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
  func play(_ cue: SoundCue, silent: Bool = false) {
    feel(cue.haptics)

    guard !silent, !SharedAudioSession.isInUse, !playing.contains(cue),
      let buffer = buffer(for: cue), let player = players[cue]
    else {
      return
    }

    do {
      try AVAudioSession.sharedInstance().setCategory(.ambient, options: .mixWithOthers)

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
        self?.playing.remove(cue)
      }
    }
    player.play()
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

  private func feel(_ steps: [SoundHapticStep]) {
    for step in steps {
      if step.at == 0 {
        Self.feel(step.kind)
      } else {
        Task {
          try? await Task.sleep(for: .seconds(step.at))
          Self.feel(step.kind)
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
