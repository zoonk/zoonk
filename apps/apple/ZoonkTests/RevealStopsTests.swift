import XCTest

@testable import Zoonk

/// Main's `reveal-stops.test.ts`: the plan's reveal keeps the rows it showed first. A row that moves
/// or appears while the learner looks puts their tap on another lesson.
final class RevealStopsTests: XCTestCase {
  /// `first-block` as a later read sends it: its first lesson done, its stops all there.
  private func read(firstDone: Bool) throws -> GoalNext {
    var fixtures =
      try XCTUnwrap(
        JSONSerialization.jsonObject(with: StudyFixtures.data("goal-next")) as? [String: Any])
    var next = try XCTUnwrap(fixtures["first-block"] as? [String: Any])
    var block = try XCTUnwrap(next["block"] as? [String: Any])
    var stops = try XCTUnwrap(block["stops"] as? [[String: Any]])

    if firstDone {
      stops[0]["status"] = "done"
    }

    block["stops"] = stops
    next["block"] = block
    fixtures = ["read": next]
    let data = try JSONSerialization.data(withJSONObject: fixtures)
    return try XCTUnwrap(JSONDecoder().decode([String: GoalNext].self, from: data)["read"])
  }

  private func changed(
    _ next: GoalNext, count: Int? = nil, nextKey: String?? = .none
  ) throws -> GoalNext {
    guard case .study(let study) = next else { return try XCTUnwrap(nil) }

    let stops = count.map { Array(study.block.stops.prefix($0)) } ?? study.block.stops

    return .study(
      StudyNext(
        block: StudyBlock(
          kind: study.block.kind, stops: stops, subject: study.block.subject,
          title: study.block.title),
        datedMock: study.datedMock, exam: study.exam, following: study.following,
        nextKey: nextKey ?? study.nextKey, returning: study.returning, review: study.review,
        stage: study.stage))
  }

  private func stops(_ next: GoalNext?) -> [GoalStop] {
    if case .study(let study)? = next { study.block.stops } else { [] }
  }

  func testALaterReadChangesTheShownRowsStateButNeverAddsOne() throws {
    let shown = try changed(read(firstDone: false), count: 2)
    let later = try read(firstDone: true)

    let kept = GoalNext.keepingShown(shown, read: later)

    XCTAssertEqual(stops(kept).map(\.key), stops(shown).map(\.key))
    XCTAssertEqual(stops(kept).first?.status, .done)
  }

  func testStartFollowsTheLatestNextStopAmongTheShownOnes() throws {
    let shown = try changed(read(firstDone: false), count: 2)
    let shownStops = stops(shown)
    let later = try changed(read(firstDone: true), nextKey: .some(shownStops.last?.key))

    guard case .study(let kept)? = GoalNext.keepingShown(shown, read: later) else {
      return XCTFail("The shown block stays")
    }

    XCTAssertEqual(kept.nextKey, shownStops.last?.key)
    XCTAssertEqual(RevealFirstSet(.study(kept))?.stop.key, shownStops.last?.key)

    let none = try changed(read(firstDone: true), nextKey: .some(nil))
    XCTAssertNil(RevealFirstSet(GoalNext.keepingShown(shown, read: none)), "Continue goes to Today")
  }

  func testTheFirstBlockReadIsShownAsItIs() throws {
    let later = try read(firstDone: false)

    XCTAssertEqual(GoalNext.keepingShown(nil, read: later), later)
    XCTAssertEqual(GoalNext.keepingShown(.preparing(writing: true), read: later), later)
  }

  func testAReadWithoutABlockLeavesTheShownOneAsItWas() throws {
    let shown = try changed(read(firstDone: false), count: 2)

    XCTAssertEqual(GoalNext.keepingShown(shown, read: .preparing(writing: false)), shown)
  }
}
