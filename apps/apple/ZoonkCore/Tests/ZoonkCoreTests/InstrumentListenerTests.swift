import Foundation
import Testing

@testable import ZoonkCore

/// The web listener's own fixtures (`packages/player/src/listening/fixtures`).
struct InstrumentListenerTests {
  @Test func usesTheWebListenersWeights() throws {
    let original = listeningURL.appending(path: "note-weights.json")

    #expect(
      try Data(contentsOf: NoteWeights.url) == Data(contentsOf: original),
      "Copy packages/player/src/listening/note-weights.json over Listening/note-weights.json")
  }

  @Test(arguments: try Expected.load().chords)
  func answersAChord(_ chord: Expected.Chord) throws {
    let events = try answers(to: chord.sound, asking: .chord(pitchClasses: chord.asked))

    let verdicts = events.compactMap { event -> Expected.Chord.Verdict? in
      guard case .chord(let check, _, _) = event else { return nil }
      return .init(foreign: check.foreign, isRight: check.isRight, missing: check.missing)
    }

    #expect(verdicts == chord.verdicts)
  }

  @Test(arguments: try Expected.load().notes)
  func answersANote(_ note: Expected.Note) throws {
    let heard = try notes(in: answers(to: note.sound, asking: .note(midi: note.asked)))

    #expect(
      heard.map { Expected.Note.Verdict(match: "\($0.match)", midi: $0.midi) } == note.verdicts)
    let first = try #require(heard.first)
    let withinCents = try Expected.load().withinCents
    #expect(abs(first.cents - note.cents) <= withinCents)
  }

  @Test func timesEachStrum() throws {
    let expected = try Expected.load()

    let starts = try answers(to: "guitar-g-then-d", asking: .note(midi: 57)).compactMap { event in
      if case .start(let at) = event { at } else { nil }
    }

    try #require(starts.count == expected.strumSeconds.count)

    for (start, strum) in zip(starts, expected.strumSeconds) {
      #expect(abs(start - strum) <= expected.withinSeconds)
    }
  }

  /// A Bluetooth headset's microphone, which has none of the highest bands.
  @Test func hearsThroughASlowMicrophone() throws {
    let rate = 16_000.0
    var listener = InstrumentListener(sampleRate: rate)
    listener.setTarget(.note(midi: 69))
    let a4 = (0..<Int(rate)).map { index in
      let time = Double(index) / rate
      return Float((1...4).reduce(0) { $0 + sin(2 * .pi * 440 * Double($1) * time) / Double($1) })
        * 0.2 * Float(exp(-2 * time))
    }

    let heard = notes(in: listener.push([Float](repeating: 0, count: Int(rate) / 4) + a4))
    #expect(heard.first?.midi == 69)
  }

  @Test func neverCreditsASoundTheAppIsMakingEvenWhileItRingsOn() throws {
    let piano = try Sound("piano-a3")
    var listener = InstrumentListener(sampleRate: piano.sampleRate)
    listener.setTarget(.note(midi: 57))
    listener.pause()
    let whilePlaying = listener.push(piano.firstHalf)
    listener.resume()

    #expect(whilePlaying + listener.push(piano.secondHalf) == [])
  }

  @Test func neverCreditsANoteStillRingingFromTheQuestionBefore() throws {
    let piano = try Sound("piano-a3")
    var listener = InstrumentListener(sampleRate: piano.sampleRate)
    listener.setTarget(.note(midi: 58))
    _ = listener.push(piano.firstHalf)
    listener.setTarget(.note(midi: 57))

    #expect(listener.push(piano.secondHalf) == [])
  }
}

@MainActor
struct LiveListenerTests {
  /// These check what is heard, not how fast a busy machine hears it.
  private let patience = Duration.seconds(60)

  @Test func hearsEverySampleOnAPhoneThatFellBehind() async throws {
    let guitar = try Sound("guitar-g-then-d")
    var plain = InstrumentListener(sampleRate: guitar.sampleRate)
    plain.setTarget(.chord(pitchClasses: [2, 7, 11]))
    let expected = plain.push(guitar.samples)
    var heard: [ListenerEvent] = []
    let live = LiveListener(sampleRate: guitar.sampleRate) { heard += $0 }
    live.setTarget(.chord(pitchClasses: [2, 7, 11]))
    live.capture(guitar.samples[...])

    try await waitForTestCondition(timeout: patience) { heard.count >= expected.count }
    #expect(heard == expected)
  }

  @Test func neverAnswersTheNextQuestionWithTheSoundOfTheOneBefore() async throws {
    let piano = try Sound("piano-a3")
    var heard: [ListenerEvent] = []
    let live = LiveListener(sampleRate: piano.sampleRate) { heard += $0 }
    live.setTarget(.note(midi: 57))
    live.capture(piano.firstHalf)
    live.setTarget(.note(midi: 69))
    live.capture(piano.secondHalf)

    let hops = Double(piano.samples.count / Frame.hop)
    let end = hops * Double(Frame.hop) / piano.sampleRate
    try await waitForTestCondition(timeout: patience) { live.reading.seconds >= end }
    await mainQueueDelivers()
    #expect(heard == [])
  }

  @Test func answersAStrumInTimeOnceTheNextIsAsked() async throws {
    let guitar = try Sound("guitar-g-then-d")
    let asked = ListenTarget.chord(pitchClasses: [2, 7, 11], inTime: true)
    var plain = InstrumentListener(sampleRate: guitar.sampleRate)
    plain.setTarget(asked)
    let expected = plain.push(guitar.samples)
    var heard: [ListenerEvent] = []
    let live = LiveListener(sampleRate: guitar.sampleRate) { heard += $0 }
    live.setTarget(asked)
    live.capture(guitar.samples[...])
    live.setTarget(asked)

    try await waitForTestCondition(timeout: patience) { heard.count >= expected.count }
    #expect(heard == expected)
  }

  private func mainQueueDelivers() async {
    await withCheckedContinuation { continuation in
      DispatchQueue.main.async { continuation.resume() }
    }
  }
}

extension LiveListener {
  fileprivate func capture(_ samples: ArraySlice<Float>) {
    let chunk = 1024

    for start in stride(from: samples.startIndex, to: samples.endIndex, by: chunk) {
      samples[start..<min(start + chunk, samples.endIndex)].withUnsafeBufferPointer {
        capture($0, at: 0)
      }
    }
  }
}

private let listeningURL = repoRootURL().appending(path: "packages/player/src/listening")

struct Sound {
  let sampleRate: Double
  let samples: [Float]

  var firstHalf: ArraySlice<Float> { samples[..<(samples.count / 2)] }
  var secondHalf: ArraySlice<Float> { samples[(samples.count / 2)...] }

  init(_ name: String) throws {
    let file = try Data(contentsOf: listeningURL.appending(path: "fixtures/\(name).wav"))

    (sampleRate, samples) = file.withUnsafeBytes { bytes in
      let rate = bytes.loadUnaligned(fromByteOffset: 24, as: UInt32.self)
      let samples = stride(from: 44, to: bytes.count, by: 2).map {
        Float(bytes.loadUnaligned(fromByteOffset: $0, as: Int16.self)) / 32_768
      }
      return (Double(rate), samples)
    }
  }
}

struct Expected: Decodable {
  struct Chord: Decodable, Sendable {
    struct Verdict: Decodable, Equatable, Sendable {
      let foreign: [Int]
      let isRight: Bool
      let missing: [Int]
    }

    let asked: [Int]
    let sound: String
    let verdicts: [Verdict]
  }

  struct Note: Decodable, Sendable {
    struct Verdict: Decodable, Equatable, Sendable {
      let match: String
      let midi: Int
    }

    let asked: Int
    let cents: Int
    let sound: String
    let verdicts: [Verdict]
  }

  let chords: [Chord]
  let notes: [Note]
  let strumSeconds: [Double]
  let withinCents: Int
  let withinSeconds: Double

  static func load() throws -> Expected {
    try JSONDecoder().decode(
      Expected.self, from: Data(contentsOf: listeningURL.appending(path: "fixtures/expected.json")))
  }
}

private func answers(to sound: String, asking target: ListenTarget) throws -> [ListenerEvent] {
  let sound = try Sound(sound)
  var listener = InstrumentListener(sampleRate: sound.sampleRate)
  listener.setTarget(target)
  return listener.push(sound.samples)
}

private func notes(in events: [ListenerEvent]) -> [HeardNote] {
  events.compactMap { if case .note(let note, _, _) = $0 { note } else { nil } }
}
