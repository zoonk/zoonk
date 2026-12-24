import XCTest

@testable import ZoonkCore

/// Core's `practice-guides.json`: every tool's practice as the API sends it, and where a miss and
/// then the right presses leave each turn.
final class PracticeGuidesTests: XCTestCase {
  private struct Practice: Decodable {
    struct Play: Decodable {
      struct Press: Decodable {
        let press: String
        let isDone, missed: Bool
        let line: String?
        let placed, struck: [String]
      }

      let presses: [Press]
      let turn: String
    }

    let plays: [Play]
    let step: LessonStep
  }

  private static let data = Result {
    try Data(
      contentsOf: URL(filePath: #filePath)
        .appending(path: "../../../../../../packages/core/fixtures/practice-guides.json")
        .standardizedFileURL)
  }

  func testEveryPracticeIsJudgedAsCoreJudgesIt() throws {
    let practices = try JSONDecoder().decode([String: Practice].self, from: Self.data.get())
    XCTAssertGreaterThan(practices.count, 40)

    for (name, practice) in practices {
      let guide = try XCTUnwrap(practice.step.guide, name)

      for play in practice.plays {
        let turn = try XCTUnwrap(guide.turns.first { $0.id == play.turn }, name)
        var work = TurnWork()

        for expected in play.presses {
          // A right press is also what "Show me" would do from here.
          if !expected.missed {
            XCTAssertEqual(turn.finishing(work).first, expected.press, "\(name) \(turn.id)")
          }
          work.presses = turn.adding(expected.press, to: work)
          let progress = turn.progress(work)
          let place = "\(name) \(turn.id) after \(work.presses)"
          XCTAssertEqual(progress.isDone, expected.isDone, place)
          XCTAssertEqual(progress.missed, expected.missed, place)
          XCTAssertEqual(progress.line, expected.line, place)
          XCTAssertEqual(progress.placed, expected.placed, place)
          XCTAssertEqual(progress.struck, expected.struck, place)
        }
      }
    }
  }
}
