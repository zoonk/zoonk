import Foundation

public struct InputLevel: Equatable, Sendable {
  /// Loudness of the newest samples: 0 is the loudest the microphone can take.
  public let db: Double
  /// Loud enough, for this room and this player, to be worth judging.
  public let isPlaying: Bool
  /// Over the quietest moment just before, so a new strum stands out from one still ringing.
  let riseDb: Double

  static let silence = InputLevel(db: LevelLimits.silenceDb, isPlaying: false, riseDb: 0)
}

struct LevelMeter {
  private let hopSeconds: Double
  private var loudest = LevelLimits.silenceDb
  private var room = 0.0
  private var recent: [Double] = []

  init(sampleRate: Double) {
    hopSeconds = Double(Frame.hop) / sampleRate
  }

  mutating func read(_ hop: [Double]) -> InputLevel {
    var energy = 0.0

    for sample in hop {
      energy += sample * sample
    }

    let db = max(LevelLimits.silenceDb, 20 * log10((energy / Double(hop.count)).squareRoot()))
    room = min(db, room + LevelLimits.roomRiseDbPerSecond * hopSeconds)
    loudest = max(db, loudest - LevelLimits.loudestFallDbPerSecond * hopSeconds)
    recent.append(db)

    if recent.count > LevelLimits.riseHops {
      recent.removeFirst()
    }

    return InputLevel(
      db: db,
      isPlaying: db > LevelLimits.quietDb && db > room + LevelLimits.overRoomDb
        && db > loudest - LevelLimits.underLoudestDb,
      riseDb: (recent.max() ?? db) - (recent.min() ?? db))
  }
}
