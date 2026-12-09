import XCTest

@testable import Zoonk

final class GoalNextTests: XCTestCase {
  private func goalNexts() throws -> [String: GoalNext] {
    try JSONDecoder().decode(
      [String: Components.Schemas.GoalNext].self, from: SetFixtures.data("goal-next")
    ).mapValues { try GoalNext($0) }
  }

  private func set(_ name: String) throws -> NextSet {
    guard case .set(let set) = try goalNexts()[name] else { return try XCTUnwrap(nil, name) }
    return set
  }

  func testEveryFixtureKeepsItsStopsThroughTheGeneratedClient() throws {
    let generated = try JSONDecoder().decode(
      [String: Components.Schemas.GoalNext].self, from: SetFixtures.data("goal-next"))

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

  func testEveryTodayFixtureReadsWithWhatComesNext() throws {
    let views = try JSONDecoder().decode(
      [String: TodayView].self, from: SetFixtures.data("today"))

    XCTAssertEqual(views["mid-set"]?.week.daysStudied, 3)
    XCTAssertEqual(
      views["mid-set"]?.missions.first?.opens?.stop?.stopKey,
      try set("mid-set-review-later").nextKey)
    XCTAssertEqual(views["mock-next"]?.next.open?.next?.kind, .mock)
    XCTAssertEqual(views["mock-next"]?.next.open?.exam?.daysLeft, 23)
    XCTAssertNil(views["preparing"]?.next.open)
    XCTAssertNil(views["finished"]?.next.open)
  }

  func testTheSetKeepsItsPlaceWhileTheReviewComesNext() throws {
    let next = try set("review-next")

    XCTAssertNotEqual(next.placeKey, next.nextKey)
    XCTAssertEqual(next.placeKey, next.set.stops.first(where: \.canStart)?.key)
  }

  func testASetsPracticeOpensOnceItsLessonsAreOver() throws {
    let next = try set("mid-set-review-later")
    let practice = try XCTUnwrap(next.set.stops.first { $0.kind == .practice })
    let later = try XCTUnwrap(next.set.stops.last { $0.kind == .lesson })

    XCTAssertFalse(next.opens(practice))
    XCTAssertTrue(next.opens(later), "Lessons are free to take in any order")
    XCTAssertFalse(
      next.opens(try XCTUnwrap(next.review?.stop)), "It waits for the day's first lesson")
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
      JSONSerialization.jsonObject(with: SetFixtures.data("completion-stories")) as? [String: Any])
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
