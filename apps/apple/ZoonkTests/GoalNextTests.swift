import XCTest

@testable import Zoonk

final class GoalNextTests: XCTestCase {
  private func fixture(_ name: String) throws -> Data {
    try Data(
      contentsOf: testSourceURL().deletingLastPathComponent()
        .appendingPathComponent("../../../packages/core/fixtures/\(name).json"))
  }

  private func goalNexts() throws -> [String: GoalNext] {
    try JSONDecoder().decode(
      [String: Components.Schemas.GoalNext].self, from: fixture("goal-next")
    ).mapValues { try GoalNext($0) }
  }

  private func set(_ name: String) throws -> NextSet {
    guard case .set(let set) = try goalNexts()[name] else { return try XCTUnwrap(nil, name) }
    return set
  }

  func testEveryFixtureKeepsItsStopsThroughTheGeneratedClient() throws {
    let generated = try JSONDecoder().decode(
      [String: Components.Schemas.GoalNext].self, from: fixture("goal-next"))

    for (name, next) in try goalNexts() {
      guard case .set(let set) = next else { continue }
      guard case .GoalNextSet(let sent) = generated[name] else {
        XCTFail("\(name) isn't a set in the client")
        continue
      }

      XCTAssertEqual(set.set.stops.map(\.key), sent.set.stops.map(\.key), name)
      XCTAssertEqual(set.review?.stop.key, sent.review?.value1.key, name)
      XCTAssertNotNil(set.next, name)
    }
  }

  func testTheDaysReviewTakesItsPlaceAmongTheSetsStops() throws {
    let next = try set("review-next")

    XCTAssertEqual(next.next?.kind, .review)
    XCTAssertEqual(next.stops.map(\.kind), [.lesson, .lesson, .review, .lesson, .practice])
    XCTAssertEqual(next.set.stops.count, 4)
  }

  func testAFinishedGoalKeepsItsOffer() throws {
    let nexts = try goalNexts()

    XCTAssertEqual(nexts["finished"], .finished(nil))
    XCTAssertEqual(nexts["preparing-writing"], .preparing(writing: true))

    guard case .finished(.level(let level)?) = nexts["finished-level"],
      case .finished(.aim(let aim)?) = nexts["finished-aim"],
      case .finished(.related(let related)?) = nexts["finished-related"]
    else { return XCTFail("An offer was lost") }

    XCTAssertEqual(level.title, "Living on dividends")
    XCTAssertEqual(aim.to, "B2")
    XCTAssertEqual(related.courses.map(\.title), ["Personal finance", "Accounting"])
  }

  /// The story leaves out a beat it can't read, so a lost one would show as a missing screen.
  func testEveryStoryFixtureKeepsItsBeats() throws {
    let stories = try XCTUnwrap(
      JSONSerialization.jsonObject(with: fixture("completion-stories")) as? [String: Any])
    var screens = Set<String>()

    for (name, value) in stories {
      guard let story = (value as? [String: Any])?["story"] as? [String: Any] else { continue }
      let sent = try XCTUnwrap(story["beats"] as? [[String: Any]], name)
      let read = try JSONDecoder().decode(
        CompletionStory.self, from: JSONSerialization.data(withJSONObject: story))

      XCTAssertEqual(read.beats.map(\.screen), sent.compactMap { $0["kind"] as? String }, name)
      screens.formUnion(read.beats.map(\.screen))
    }

    XCTAssertTrue(screens.isSuperset(of: ["week", "setDone", "nextLevel"]))
  }
}
