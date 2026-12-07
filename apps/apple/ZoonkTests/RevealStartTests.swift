import XCTest

@testable import Zoonk

/// The plan's reveal, in setup or on Today, has one way in: it names lesson 1 and opens it.
@MainActor
final class RevealStartTests: XCTestCase {
  func testOnlySetupRepeatsTheGoalNameBelowTheRevealTitle() {
    let goalName = "Understand the stock market"

    XCTAssertEqual(RevealHeading(goalName: goalName, placement: .setup).goalLine, goalName)
    XCTAssertNil(RevealHeading(goalName: goalName, placement: .today).goalLine)
  }

  func testRevealKeepsItsPlanPaneBesideTheColumnWithTheSidebarOpen() {
    let compactWindow: CGFloat = 1_032
    let wideWindow: CGFloat = 1_040
    let content = PaneSpace(width: wideWindow - 280)

    XCTAssertEqual(
      content.pages(primaryShare: 0.55, stacked: false, breakpointWidth: wideWindow),
      .init(primary: 400, gap: 0))
    XCTAssertNotNil(PaneSpace(width: wideWindow).pages(primaryShare: 0.55, stacked: false))
    XCTAssertNil(content.pages(primaryShare: 0.55, stacked: false, breakpointWidth: compactWindow))
    XCTAssertNil(content.pages(primaryShare: 0.55, stacked: true, breakpointWidth: wideWindow))
  }

  func testStartLessonOneEndsTheRevealThenOpensTheLesson() async throws {
    let router = AppRouter()
    var done: [String] = []
    let day = try day(blocks: [block(position: 0, kind: "learn", lessonID: "l1")], next: 0)

    XCTAssertEqual(RevealAction(day), .lessonOne)

    let failure = await RevealStarter(
      router: router,
      markRevealed: { done.append("revealed") },
      readToday: { done.append("today") },
      open: { block, _ in
        done.append("opened")
        return .done(
          .instantLesson(lessonID: block.lessonId ?? "", sessionID: nil, opening: .block("b0")))
      }
    ).start(on: day)

    XCTAssertNil(failure)
    XCTAssertEqual(done, ["revealed", "today", "opened"])

    // The lesson comes in over the session it goes on into, on the next turn.
    try await waitForTestCondition("Lesson 1 didn't open: \(router.tasks)") {
      guard case .lesson(let lessonID, _, _, _, _, _) = router.tasks.last else {
        return false
      }

      return lessonID == "l1"
    }
  }

  func testARevealThatDidntSaveOpensNothingAndSaysSo() async throws {
    let router = AppRouter()
    var opened = false
    let day = try day(blocks: [block(position: 0, kind: "learn", lessonID: "l1")], next: 0)

    let failure = await RevealStarter(
      router: router,
      markRevealed: { throw OnboardingError.failed(.network) },
      readToday: {},
      open: { _, _ in
        opened = true
        return .failed(.network)
      }
    ).start(on: day)

    XCTAssertEqual(failure, .save)
    XCTAssertFalse(opened)
    XCTAssertEqual(router.tasks, [])
  }

  func testTheActionSaysWhereItLeads() throws {
    let lesson = block(position: 0, kind: "learn", lessonID: "l1")
    let practice = block(position: 0, kind: "practice")
    let done = block(position: 0, kind: "learn", lessonID: "l1", status: "completed")
    let next = block(position: 1, kind: "learn", lessonID: "l2")

    XCTAssertEqual(RevealAction(try day(blocks: [lesson], next: 0)), .lessonOne)
    XCTAssertEqual(RevealAction(try day(blocks: [practice], next: 0)), .step)
    XCTAssertEqual(RevealAction(try day(blocks: [done, next], next: 1)), .keepGoing)
    XCTAssertEqual(RevealAction(try day(blocks: [lesson], next: nil)), .today)
    XCTAssertEqual(RevealAction(nil), .today)
  }

  private func block(
    position: Int, kind: String, lessonID: String? = nil, status: String = "pending"
  ) -> String {
    """
    {"maps":null,"answered":0,"lesson":null,"areaId":null,"brainPower":0,"canDo":null,"areas":[],"topics":[],"canTestOut":false,"capsules":[],
    "chapterId":null,"checkpoint":null,"estimatedBrainPower":5,
    "estimatedMinutes":6,"extra":false,"fullReview":false,"kind":"\(kind)",
    "lessonId":\(lessonID.map { "\"\($0)\"" } ?? "null"),"mistakesOnly":false,"netScored":false,"opensInPlayer":\(lessonID != nil),"oftenTested":false,
    "planItemId":null,"planItemKey":null,"position":\(position),"preparing":false,"questions":3,
    "refresh":false,"reinforcement":false,"screen":"\(lessonID == nil ? "session" : "lesson")","status":"\(status)",
    "subject":null,"title":"What a stock is","waitReason":null,"weakest":false}
    """
  }

  private func day(blocks: [String], next: Int? = 0) throws -> StudyDay {
    try decode(
      """
      {"blocks":[\(blocks.joined(separator: ","))],"brainPower":0,"catchUp":null,"current":true,
      "dayEndsAt":1793242800000,"emptyDay":null,
      "examAccess":{"includesMockExams":true},"examTomorrow":false,
      "extraTime":{"available":false,"lessons":[],"minutes":10,"reason":null},"freshStart":null,
      "hyperdrive":{"level":1,"streak":0},"fullMeal":{"bonus":50,"earned":false,"ready":false},"goalId":"g1",
      "lessonsComing":false,"lessonsToPrepare":false,
      "localDate":"2026-12-07","minutes":{"dailyGoal":15,"done":0,"left":15,"planned":15},
      "missions":[],"nextPosition":\(next.map(String.init) ?? "null"),
      "pauseSuggested":false,"sessionBar":{"completed":0,"total":1},"state":"underway",
      "week":{"days":[],"nextStudyDate":null},"status":"unstarted"}
      """)
  }

  private func decode<Value: Decodable>(_ json: String) throws -> Value {
    try JSONDecoder().decode(Value.self, from: Data(json.utf8))
  }
}
