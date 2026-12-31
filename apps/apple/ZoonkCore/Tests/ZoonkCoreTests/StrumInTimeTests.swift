import Testing

@testable import ZoonkCore

/// The web's `strum-in-time.test.ts`: the recorded C chord on every strum of a part that keeps time.
@MainActor
struct StrumInTimeTests {
  /// Where the recorded chord is struck.
  private static let struck = 0.06
  private static let tail = 1.5
  private static let chunk = 1024

  private final class Ear: PlayEar {
    /// The session changes it on the main actor only while no sound is being heard.
    nonisolated(unsafe) var listener: InstrumentListener
    init(sampleRate: Double) { listener = InstrumentListener(sampleRate: sampleRate) }
    func pause() { listener.pause() }
    func resume() { listener.resume() }
    func setTarget(_ target: ListenTarget?) { listener.setTarget(target) }

    /// Off the main actor, as the app hears: it takes seconds, and every other test waits for it.
    @concurrent nonisolated func hear(_ samples: ArraySlice<Float>) async -> [ListenerEvent] {
      listener.push(samples)
    }
  }

  /// Two strums to a beat, then a rest: the least time a chord has to be judged in.
  private func strums(asking pitchClasses: [Int]) throws -> PlayScore {
    try score("guitar") { score in
      let parts = score["parts"] as! [[String: Any]]
      let steps = parts.flatMap { $0["steps"] as! [[String: Any]] }
      let chord = steps.first { $0["kind"] as? String == "chord" }!
      let strums = [1, 0.5, 0.5, 1].map { beats in
        chord.merging(["beats": beats, "pitchClasses": pitchClasses]) { $1 }
      }
      var part = parts[0]
      part["pace"] = "beat"
      part["pickup"] = nil
      part["steps"] = strums + [["beats": 1, "kind": "rest"]]
      part["tempo"] = 50
      part["times"] = 2
      score["parts"] = [part]
    }
  }

  /// The share heard, each strum `offsets` seconds away from its beat in turn.
  private func heard(asking pitchClasses: [Int], offsets: [Double]) async throws -> Double {
    let chord = try Sound("guitar-c-chord-48khz")
    let score = try strums(asking: pitchClasses)
    let ear = Ear(sampleRate: chord.sampleRate)
    let speaker = Speaker()
    var clock = 0.0
    let session = PlaySession(
      score: score, work: PlayWork(score), speaker: speaker, now: { clock })
    session.start(ear: ear)

    let timeline = try #require(session.timeline)
    var input = [Float](
      repeating: 0, count: Int((timeline.endsAt + Self.tail) * chord.sampleRate))

    for (index, start) in timeline.starts.enumerated() where !session.part.sequence[index].isRest {
      let at = start + offsets[index % offsets.count] - Self.struck
      let from = Int(at * chord.sampleRate)
      input.replaceSubrange(from..<from + chord.samples.count, with: chord.samples)
    }

    for from in stride(from: 0, to: input.count, by: Self.chunk) {
      clock = Double(from + Self.chunk) / chord.sampleRate
      let events = await ear.hear(input[from..<min(from + Self.chunk, input.count)])
      session.hear(events, midi: ear.listener.reading.midi)
      session.tick()
    }

    let sounds = session.work.marks[0].filter { $0 != .rest }
    return Double(sounds.count { $0 == .heard }) / Double(sounds.count)
  }

  @Test(arguments: [[0], [-0.04], [0.15], [-0.09, 0.11, -0.03, 0.14, 0.06]])
  func hearsEveryChordOnTheBeatEarlyLateOrUneven(offsets: [Double]) async throws {
    #expect(try await heard(asking: [0, 4, 7], offsets: offsets) == 1)
  }

  @Test func doesNotTakeAnotherChordForTheOneAsked() async throws {
    #expect(try await heard(asking: [0, 4, 9], offsets: [0]) == 0)
  }
}
