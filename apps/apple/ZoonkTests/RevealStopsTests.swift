import XCTest

@testable import Zoonk

/// Main's `reveal-stops.test.ts`: the plan's reveal keeps the rows it showed first. A row that moves
/// or appears while the learner looks puts their tap on another lesson.
final class RevealStopsTests: XCTestCase {
  /// `first-set` as a later read sends it: its first lesson done, its stops all there.
  private func read(firstDone: Bool) throws -> GoalNext {
    var fixtures =
      try XCTUnwrap(
        JSONSerialization.jsonObject(with: SetFixtures.data("goal-next")) as? [String: Any])
    var next = try XCTUnwrap(fixtures["first-set"] as? [String: Any])
    var set = try XCTUnwrap(next["set"] as? [String: Any])
    var stops = try XCTUnwrap(set["stops"] as? [[String: Any]])

    if firstDone {
      stops[0]["status"] = "done"
    }

    set["stops"] = stops
    next["set"] = set
    fixtures = ["read": next]
    let data = try JSONSerialization.data(withJSONObject: fixtures)
    return try XCTUnwrap(JSONDecoder().decode([String: GoalNext].self, from: data)["read"])
  }

  private func trimmed(_ next: GoalNext, to count: Int) throws -> GoalNext {
    guard case .set(let set) = next else { return try XCTUnwrap(nil) }

    return .set(
      NextSet(
        datedMock: set.datedMock, exam: set.exam, following: set.following, nextKey: set.nextKey,
        review: set.review,
        set: GoalSet(
          id: set.set.id, kind: set.set.kind, stops: Array(set.set.stops.prefix(count)),
          title: set.set.title)))
  }

  private func stops(_ next: GoalNext?) -> [GoalStop] {
    if case .set(let set)? = next { set.set.stops } else { [] }
  }

  func testALaterReadChangesTheShownRowsStateButNeverAddsOne() throws {
    let shown = try trimmed(read(firstDone: false), to: 2)
    let later = try read(firstDone: true)

    let kept = GoalNext.keepingShown(shown, read: later)

    XCTAssertEqual(stops(kept).map(\.key), stops(shown).map(\.key))
    XCTAssertEqual(stops(kept).first?.status, .done)
  }

  func testStartFollowsTheLatestNextStopAmongTheShownOnes() throws {
    let shown = try trimmed(read(firstDone: false), to: 2)
    let shownStops = stops(shown)
    let later = try nextKey(read(firstDone: true), shownStops.last?.key)

    guard case .set(let kept)? = GoalNext.keepingShown(shown, read: later) else {
      return XCTFail("The shown set stays")
    }

    XCTAssertEqual(kept.nextKey, shownStops.last?.key)
    XCTAssertEqual(RevealFirstSet(.set(kept))?.stop.key, shownStops.last?.key)

    let none = try nextKey(read(firstDone: true), nil)
    XCTAssertNil(RevealFirstSet(GoalNext.keepingShown(shown, read: none)), "Continue goes to Today")
  }

  private func nextKey(_ next: GoalNext, _ key: String?) throws -> GoalNext {
    guard case .set(let set) = next else { return try XCTUnwrap(nil) }

    return .set(
      NextSet(
        datedMock: set.datedMock, exam: set.exam, following: set.following, nextKey: key,
        review: set.review, set: set.set, preparesMore: set.preparesMore))
  }

  func testTheFirstSetReadIsShownAsItIs() throws {
    let later = try read(firstDone: false)

    XCTAssertEqual(GoalNext.keepingShown(nil, read: later), later)
    XCTAssertEqual(
      GoalNext.keepingShown(.preparing(writing: true), read: later), later)
  }

  func testAnotherSetLeavesTheShownOneAsItWas() throws {
    let shown = try trimmed(read(firstDone: false), to: 2)

    XCTAssertEqual(GoalNext.keepingShown(shown, read: .preparing(writing: false)), shown)
  }
}
