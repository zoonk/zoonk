import XCTest

@testable import ZoonkCore

/// Core's `play-sets.json`: every kind of instrument as the API sends it.
final class PlaySetsTests: XCTestCase {
  private struct Fixtures: Decodable {
    let answers: [String: LessonAnswer]
    let block: PlaySetView
    let explanation: LessonStep
    let steps: [String: LessonStep]
  }

  private static let data = Result {
    try Data(
      contentsOf: URL(filePath: #filePath)
        .appending(path: "../../../../../../packages/core/fixtures/play-sets.json")
        .standardizedFileURL)
  }

  private func fixtures() throws -> Fixtures {
    try JSONDecoder().decode(Fixtures.self, from: Self.data.get())
  }

  /// The app writes a missing value where the API sends null; a string that isn't played stays null.
  private static func withoutNulls(_ value: JSONValue) -> JSONValue {
    switch value {
    case .object(let fields): .object(fields.filter { $0.value != .null }.mapValues(withoutNulls))
    case .array(let items): .array(items.map(withoutNulls))
    default: value
    }
  }

  func testEverySetKeepsItsWholeScoreThroughTheApp() throws {
    let sent = Self.withoutNulls(try JSONDecoder().decode(JSONValue.self, from: Self.data.get()))
    let fixtures = try fixtures()
    XCTAssertEqual(fixtures.steps.count, 8)

    for (name, step) in fixtures.steps {
      guard case .activity(let content) = step.content else {
        XCTFail("\(name) isn't playable")
        continue
      }
      XCTAssertEqual(
        try JSONValue(encoding: content.score), sent["steps"]?[name]?["score"], name)
    }

    XCTAssertEqual(try JSONValue(encoding: fixtures.block), sent["block"])

    guard case .explanation(let explanation) = fixtures.explanation.content else {
      return XCTFail("The new thing isn't shown")
    }
    XCTAssertEqual(
      try JSONValue(encoding: explanation.explore?.score), sent["explanation"]?["score"])
  }

  func testALessonsHeaderCountsEachPartOfASet() throws {
    let step = try XCTUnwrap(fixtures().steps["guitar"])
    guard case .activity(let content) = step.content, let score = content.score else {
      return XCTFail("The guitar set isn't playable")
    }
    var state = LessonPlayerState(lessonId: "lesson", steps: [step])
    XCTAssertEqual(state.segments, [.current, .ahead, .ahead, .ahead, .ahead])

    state.continueLesson()
    XCTAssertEqual(state.segments, [.done, .current, .ahead, .ahead, .ahead])

    var work = PlayWork(score)
    work.part = 1
    let draft = String(decoding: try JSONEncoder().encode(work), as: UTF8.self)
    state.editPractice(work: [PlayWork.draftKey: draft])
    XCTAssertEqual(state.segments, [.done, .done, .current, .ahead, .ahead])
  }

  func testASetIsFinishedByEarOrInPlayAlongButNotHalfway() throws {
    let fixtures = try fixtures()
    guard case .activity(let content) = try XCTUnwrap(fixtures.steps["guitar"]).content else {
      return XCTFail("The guitar set isn't playable")
    }
    let tool = try XCTUnwrap(content.tool)

    for (name, answer) in fixtures.answers {
      guard case .activity(let played) = answer else { return XCTFail(name) }
      XCTAssertTrue(tool.complete(played), name)
      XCTAssertEqual(try ActivityAnswer.played(XCTUnwrap(played.played)), played, name)
    }

    let half = PlayedSet(
      listened: true,
      parts: [
        .init(key: "three-notes/down", heard: 1, helped: 0, switched: false, tempo: 60)
      ])
    XCTAssertFalse(tool.complete(try .played(half)))
  }
}
