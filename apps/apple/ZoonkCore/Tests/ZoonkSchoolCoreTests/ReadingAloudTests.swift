import Foundation
import Testing
import ZoonkCore
import ZoonkSchoolCore

@MainActor
struct ReadingAloudTests {
  private static let words = 6
  private let api = FakeReading()
  private let microphone = FakeMicrophone()

  @Test func theLastWordEndsTheReadingByItself() async throws {
    let reading = try await started()
    microphone.say()
    try await eventually { reading.at == 3 }
    #expect(reading.step == .reading)
    microphone.say()
    try await eventually { reading.step == .ready }
    #expect(reading.result?.pace == 92)
    #expect(!microphone.isOn)
  }

  @Test func aPieceLostOnTheWayGoesAgainAndOneThatNeverArrivesSavesNothing() async throws {
    let reading = try await started()
    api.failures = [APIError.network]
    microphone.say()
    try await eventually { reading.at == 3 }
    #expect(api.heard == [0])

    api.failures = Array(repeating: APIError.network, count: 4)
    microphone.say()
    try await eventually { reading.step == .failed }
    #expect(api.finishes == 0)
    #expect(!microphone.isOn)
  }

  @Test func nobodyIsHeardOnceTheAppLeavesTheScreen() async throws {
    let reading = try await started()
    #expect(microphone.isOn)
    reading.leave()
    #expect(!microphone.isOn)
    #expect(reading.step == .ready)
  }

  @Test func leavingWhileTheMicrophoneIsBeingTurnedOnTurnsItOff() async throws {
    let reading = reading()
    microphone.isHeld = true
    reading.start(words: Self.words)
    try await eventually { microphone.wasAsked }
    reading.leave()
    microphone.isHeld = false
    try await eventually { microphone.wasOn && !microphone.isOn }
    #expect(reading.step == .ready)
  }

  @Test func aChildWhoReadALotTodayIsToldToRestNotThatItFailed() async throws {
    let reading = reading()
    api.failures = [SchoolRefusal(code: "REFUSED", reason: "enoughForToday")]
    reading.start(words: Self.words)
    try await eventually { reading.step == .enough }
  }

  @Test func monthsAreDrawnOnlyWhenTheyGrew() {
    let months = [
      ReadingMonth(month: "2026-01", pace: 70), ReadingMonth(month: "2026-02", pace: 80),
    ]
    #expect(
      ReadingMonth.growth(in: "2026-03", of: months, pace: 92).map(\.pace) == [70, 80, 92])
    #expect(ReadingMonth.growth(in: "2026-03", of: months, pace: 80).isEmpty)
    #expect(ReadingMonth.growth(in: "2026-02", of: months, pace: 75).map(\.pace) == [70, 75])
  }

  private func reading() -> ReadingAloud {
    ReadingAloud(api: api, microphone: microphone, pause: { _ in await Task.yield() })
  }

  private func started() async throws -> ReadingAloud {
    let reading = reading()
    reading.start(words: Self.words)
    try await eventually { reading.step == .reading }
    return reading
  }
}

/// A word cut in two is heard as two wrong ones, and the child is told they misread it.
struct VoiceCutterTests {
  private func sound(_ ms: Int, _ level: Float) -> [Float] {
    (0..<(VoiceCutter.rate / 1000 * ms)).map { $0.isMultiple(of: 2) ? level : -level }
  }

  private func seconds(_ piece: [Float]) -> Double {
    Double(piece.count) / Double(VoiceCutter.rate)
  }

  @Test func aPieceEndsAtAPauseAndNeverBeforeTwoSeconds() {
    var cutter = VoiceCutter()
    let pieces = cutter.add(
      sound(1000, 0.5) + sound(400, 0.01) + sound(1500, 0.5) + sound(300, 0.01))
    #expect(pieces.map(seconds) == [3.15])

    var whisper = VoiceCutter()
    #expect(whisper.add(sound(2200, 0.02) + sound(300, 0.001)).count == 1)
  }

  @Test func aVoiceThatNeverStopsIsCutWhereItIsLowest() {
    var cutter = VoiceCutter()
    let pieces = cutter.add(sound(6000, 0.5) + sound(100, 0.2) + sound(2900, 0.5))
    #expect(pieces.map(seconds) == [6.05])
  }

  @Test func nothingSaidIsLostHoweverItArrives() {
    let said = sound(2400, 0.5) + sound(300, 0.01) + sound(1300, 0.4)
    var cutter = VoiceCutter()
    var sent: [Float] = []

    for start in stride(from: 0, to: said.count, by: 777) {
      sent += cutter.add(Array(said[start..<min(start + 777, said.count)])).flatMap(\.self)
    }
    sent += cutter.end() ?? []

    #expect(sent == Array(said.prefix(sent.count)))
    #expect(said.count - sent.count < VoiceCutter.rate / 20)
  }

  /// The school's side refuses a file whose header says anything else.
  @Test func aPieceIsAWaveFileOfItsOwnLength() {
    let file = VoiceCutter.file(of: [0, 1, -1])
    #expect(file.count == 50)
    #expect(file.prefix(4) == Data("RIFF".utf8))
    #expect(file[4..<8] == Data([42, 0, 0, 0]))
    #expect(file[24..<28] == Data([0x80, 0x3E, 0, 0]))
    #expect(file.suffix(4) == Data([0xFF, 0x7F, 0x01, 0x80]))
  }
}

@MainActor
private final class FakeReading: ReadingAPI {
  var failures: [any Error] = []
  var heard: [Int] = []
  var finishes = 0

  func start() async throws -> ReadingTry {
    if !failures.isEmpty { throw failures.removeFirst() }
    return ReadingTry(attemptID: "try", workID: "work")
  }

  func hear(_ voice: Data, number: Int, in reading: ReadingTry) async throws -> Int {
    if !failures.isEmpty { throw failures.removeFirst() }
    heard.append(number)
    return [3, 6][number]
  }

  func finish(_ reading: ReadingTry) async throws -> ReadingResult {
    finishes += 1
    return ReadingResult(hardWords: ["harbor"], pace: 92)
  }
}

@MainActor
private final class FakeMicrophone: ReadingMicrophone, VoiceListening {
  let level: Float = 0.5
  let (pieces, said) = AsyncThrowingStream.makeStream(of: [Float].self, throwing: (any Error).self)
  /// It takes its time to be turned on.
  var isHeld = false
  private(set) var isOn = false
  private(set) var wasAsked = false
  private(set) var wasOn = false

  func isAllowed() async -> Bool { true }

  func listen() async throws -> any VoiceListening {
    wasAsked = true
    while isHeld { await Task.yield() }
    (isOn, wasOn) = (true, true)
    return self
  }

  func say() { said.yield([0, 0]) }

  func stop() {
    isOn = false
    said.finish()
  }
}
