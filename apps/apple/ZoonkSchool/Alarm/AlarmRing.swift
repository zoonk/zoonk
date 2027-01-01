import AVFoundation

/// Two notes, as a desk phone does, over whatever else plays.
@MainActor
final class AlarmRing {
  private static let rate = 22_050.0
  private static let notes: [(at: Double, hertz: Double)] = [
    (0, 880), (0.25, 660), (0.5, 880), (0.75, 660),
  ]
  private static let noteSeconds = 0.2

  private lazy var player = try? AVAudioPlayer(data: Self.wave())

  func play() {
    // Somebody recording or listening keeps the session as they have it, and hears this in it.
    if !SharedAudioSession.isInUse {
      try? AVAudioSession.sharedInstance().setCategory(.playback, options: .mixWithOthers)
    }
    player?.play()
  }

  /// A file of one second, each note fading out.
  private static func wave() -> Data {
    let samples = (0..<Int(rate)).map { frame -> Int16 in
      let time = Double(frame) / rate
      guard let note = notes.last(where: { $0.at <= time }), time - note.at < noteSeconds
      else { return 0 }
      let volume = 0.25 * pow(0.004, (time - note.at) / noteSeconds)
      return Int16(sin(2 * .pi * note.hertz * (time - note.at)) * volume * Double(Int16.max))
    }
    let size = UInt32(samples.count * 2)

    var file = Data("RIFF".utf8)
    func add(_ value: some FixedWidthInteger) {
      withUnsafeBytes(of: value.littleEndian) { file.append(contentsOf: $0) }
    }
    add(36 + size)
    file.append(contentsOf: "WAVEfmt ".utf8)
    add(UInt32(16))
    add(UInt16(1))
    add(UInt16(1))
    add(UInt32(rate))
    add(UInt32(rate) * 2)
    add(UInt16(2))
    add(UInt16(16))
    file.append(contentsOf: "data".utf8)
    add(size)
    for sample in samples { add(sample) }
    return file
  }
}
