import XCTest

@testable import ZoonkCore

/// Core's `play-work.json`: sets left halfway, as every client keeps them in a lesson's draft.
@MainActor
final class PlayWorkTests: XCTestCase {
  private struct Left: Decodable {
    let step: Int
    let work: JSONValue
  }

  private struct Sets: Decodable {
    struct Step: Decodable { let score: PlayScore }
    let steps: [String: Step]
  }

  private final class Ear: PlayEar {
    func pause() {}
    func resume() {}
    func setTarget(_ target: ListenTarget?) {}
  }

  private final class Speaker: PlaySpeaker {
    func click(at times: [Double]) {}
    func play(_ notes: [PlayNote]) {}
    func stop() {}
  }

  private func fixture<T: Decodable>(_ name: String) throws -> T {
    let url = URL(filePath: #filePath)
      .appending(path: "../../../../../../packages/core/fixtures/\(name).json").standardizedFileURL
    return try JSONDecoder().decode(T.self, from: Data(contentsOf: url))
  }

  func testASetLeftOnTheWebOrAndroidGoesOnAtTheSameStepAndIsKeptAsTheyKeepIt() throws {
    let sets: Sets = try fixture("play-sets")
    let left: [String: Left] = try fixture("play-work")

    for (name, kept) in left {
      let score = try XCTUnwrap(sets.steps[name]).score
      let work = try JSONDecoder().decode(PlayWork.self, from: JSONEncoder().encode(kept.work))
      XCTAssertTrue(work.fits(score), name)
      XCTAssertEqual(try JSONValue(encoding: work), kept.work, name)

      let session = PlaySession(score: score, work: work, speaker: Speaker(), now: { 0 })
      session.start(ear: Ear())

      XCTAssertEqual(session.stage, .playing, name)
      XCTAssertEqual(session.work.part, work.part, name)
      XCTAssertEqual(session.step, kept.step, name)
    }
  }
}
