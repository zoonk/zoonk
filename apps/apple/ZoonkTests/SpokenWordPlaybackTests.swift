import XCTest

@testable import Zoonk

@MainActor
final class SpokenWordPlaybackTests: XCTestCase {
  private let word = SpokenHeard.PracticeWord(
    text: "cloud", audioUrl: nil, respelling: nil, tip: nil, takeClip: 300..<700)

  func testLateCompletionCannotRestartTheReferenceOrDisableAnotherTake() async throws {
    let playback = SpokenWordPlayback()
    let output = WordOutput()
    let audio = output.audio

    playback.play(word, audio: audio, language: "en", paces: [.normal], take: Data([1]))
    let first = playback.playing
    _ = try await waitForTestCondition { output.held != nil }

    playback.play(word, audio: audio, language: "en", paces: [.slow], take: nil)
    await playback.playing?.value
    output.held?.resume()
    await first?.value
    XCTAssertEqual(output.rates, [LessonAudio.slowRate])
    XCTAssertEqual(playback.clip(for: word), 300..<700)

    playback.play(word, audio: audio, language: "en", paces: [.normal], take: Data([2]))
    await playback.playing?.value
    XCTAssertNil(playback.clip(for: word))
    XCTAssertEqual(output.rates, [LessonAudio.slowRate, 1])

    playback.leave(audio)
    playback.play(word, audio: audio, language: "en", paces: [.normal], take: Data([3]))
    await playback.playing?.value
    XCTAssertEqual(output.takes, [Data([1]), Data([2]), Data([3])])
    XCTAssertEqual(output.rates, [LessonAudio.slowRate, 1, 1])
  }
}

@MainActor
private final class WordOutput {
  var held: TestContinuation<Void>?
  var takes: [Data] = []
  var rates: [Float] = []

  var audio: LessonAudio {
    LessonAudio(
      play: { _, _, _, _ in
        XCTFail("No recording supplied")
        return .failed
      },
      speak: { _, _, _, rate, _, _ in self.rates.append(rate) },
      playTake: { data, range, _ in
        XCTAssertEqual(range, 300..<700)
        self.takes.append(data)
        if data == Data([1]) {
          await withTestVoidContinuation { self.held = $0 }
        }
        if data != Data([3]) { throw APIError.unavailable }
      },
      stop: { _ in })
  }
}
