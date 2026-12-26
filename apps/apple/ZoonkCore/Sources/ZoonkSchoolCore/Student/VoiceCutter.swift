import Foundation

/// Cuts a voice into pieces at its pauses, so no word is split and each is heard a moment after it's
/// said, as the web's `createVoiceCutter` does. A piece leaves here once and isn't kept.
public struct VoiceCutter {
  /// The one rate a child's voice is sent at, in samples a second.
  public static let rate = 16_000
  private static let windowMs = 50
  private static let window = rate * windowMs / 1000
  /// A pause this long is between words, whoever reads.
  private static let pause = 250 / windowMs
  private static let shortest = 2000 / windowMs
  /// With no pause by now, it's cut where the voice was lowest.
  private static let longest = 9000 / windowMs
  /// Against the loudest moment so far, so a whisper has pauses too.
  private static let quietShare: Float = 0.18

  /// How loud it is now, from 0 to 1.
  public private(set) var level: Float = 0
  private var waiting: [Float] = []
  private var windows: [[Float]] = []
  private var levels: [Float] = []
  private var loudest: Float = 0

  public init() {}

  /// Answers with the pieces that ended in `samples`.
  public mutating func add(_ samples: [Float]) -> [[Float]] {
    waiting += samples
    var pieces: [[Float]] = []
    var start = 0

    while waiting.count - start >= Self.window {
      if let piece = addWindow(Array(waiting[start..<(start + Self.window)])) {
        pieces.append(piece)
      }
      start += Self.window
    }

    waiting.removeFirst(start)
    return pieces
  }

  /// What's left when they stop.
  public mutating func end() -> [Float]? {
    waiting = []
    return windows.isEmpty ? nil : cut(windows.count)
  }

  private mutating func addWindow(_ samples: [Float]) -> [Float]? {
    level = (samples.reduce(0) { $0 + $1 * $1 } / Float(samples.count)).squareRoot()
    windows.append(samples)
    levels.append(level)
    loudest = max(loudest, level)

    if levels.count >= Self.shortest,
      levels.suffix(Self.pause).allSatisfy({ $0 < loudest * Self.quietShare })
    {
      return cut(windows.count)
    }

    return windows.count >= Self.longest ? cut(lowest + 1) : nil
  }

  private var lowest: Int {
    let late = levels.indices.suffix(from: levels.count / 2)
    return late.min { levels[$0] < levels[$1] } ?? late.lowerBound
  }

  private mutating func cut(_ count: Int) -> [Float] {
    let piece = windows.prefix(count).flatMap(\.self)
    windows.removeFirst(count)
    levels.removeFirst(count)
    return piece
  }

  /// Samples from -1 to 1 as the one file the school's side hears: WAV, one channel, 16 bits.
  public static func file(of samples: [Float]) -> Data {
    let bytes = samples.count * 2
    var file = Data("RIFF".utf8)
    func append(_ value: some FixedWidthInteger, to file: inout Data) {
      withUnsafeBytes(of: value.littleEndian) { file.append(contentsOf: $0) }
    }

    append(UInt32(36 + bytes), to: &file)
    file.append(Data("WAVEfmt ".utf8))
    append(UInt32(16), to: &file)
    append(UInt16(1), to: &file)
    append(UInt16(1), to: &file)
    append(UInt32(rate), to: &file)
    append(UInt32(rate * 2), to: &file)
    append(UInt16(2), to: &file)
    append(UInt16(16), to: &file)
    file.append(Data("data".utf8))
    append(UInt32(bytes), to: &file)
    for sample in samples { append(Int16(max(-1, min(1, sample)) * 32_767), to: &file) }
    return file
  }
}
