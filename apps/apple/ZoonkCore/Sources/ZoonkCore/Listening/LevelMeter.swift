import Foundation

public struct InputLevel: Equatable, Sendable {
  /// Loudness of the newest samples: 0 is the loudest the microphone can take.
  public let db: Double
  public let isClipped: Bool
  /// Loud enough, for this room and this player, to be worth judging.
  public let isPlaying: Bool
  /// Over the quietest moment just before, so a new strum stands out from one still ringing.
  let riseDb: Double

  static let silence = InputLevel(
    db: LevelLimits.silenceDb, isClipped: false, isPlaying: false, riseDb: 0)
}

struct LevelMeter {
  private let hopSeconds: Double
  private var loudest = LevelLimits.silenceDb
  private var room = 0.0
  private var clippedShare = 0.0
  private var recent: [Double] = []

  init(sampleRate: Double) {
    hopSeconds = Double(Frame.hop) / sampleRate
  }

  mutating func read(_ hop: [Double]) -> InputLevel {
    var energy = 0.0
    var clipped = 0.0

    for sample in hop {
      energy += sample * sample
      clipped += abs(sample) >= LevelLimits.clippedValue ? 1 : 0
    }

    let count = Double(hop.count)
    let db = max(LevelLimits.silenceDb, 20 * log10((energy / count).squareRoot()))
    room = min(db, room + LevelLimits.roomRiseDbPerSecond * hopSeconds)
    loudest = max(db, loudest - LevelLimits.loudestFallDbPerSecond * hopSeconds)
    recent.append(db)

    if recent.count > LevelLimits.riseHops {
      recent.removeFirst()
    }

    clippedShare += (clipped / count - clippedShare) * hopSeconds

    return InputLevel(
      db: db,
      isClipped: clippedShare > LevelLimits.clippedShare,
      isPlaying: db > LevelLimits.quietDb && db > room + LevelLimits.overRoomDb
        && db > loudest - LevelLimits.underLoudestDb,
      riseDb: (recent.max() ?? db) - (recent.min() ?? db))
  }
}
