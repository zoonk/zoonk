import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

/// A hand-in answers with the graded mock at once, and what it earned is recorded a moment later.
@MainActor
final class MockSettlingTests: XCTestCase {
  private static let pace = MockRun.FollowPace(
    fast: .milliseconds(10), fastFor: .seconds(10), slow: .milliseconds(10),
    wakeAfter: .milliseconds(80))

  /// Fails when the learner waits for a second read after handing in.
  func testHandingInShowsTheMockItAnsweredWithoutReadingItAgain() async throws {
    let transport = SettlingTransport(
      reads: [SettlingTransport.view(.running)],
      handIn: SettlingTransport.view(.finished, settling: true))
    let run = try await open(transport)

    await run.finish()

    XCTAssertEqual(run.view?.status, .finished)
    XCTAssertEqual(run.view?.settling, true)
    XCTAssertNotNil(run.view?.result, "The score shows at once")
    let gets = await transport.gets
    XCTAssertEqual(gets, 1, "Only the opening read")
  }

  /// Fails when a result opened while its settlement's start was lost waits forever, or when the
  /// app keeps handing the mock in.
  func testAMockOpenedWhileSettlingIsStartedAgainOnce() async throws {
    let settling = SettlingTransport.view(.finished, settling: true)
    let transport = SettlingTransport(
      reads: Array(repeating: settling, count: 20)
        + [SettlingTransport.view(.finished, settling: false)],
      handIn: settling)
    let run = try await open(transport)

    await run.follow()

    XCTAssertEqual(run.view?.settling, false)
    XCTAssertFalse(run.isFollowingSettlement)
    let finishes = await transport.finishes
    XCTAssertEqual(finishes, 1, "One nudge, with no hand-in from this device")
  }

  /// Fails when a settlement whose start was lost leaves the learner waiting forever, or when the
  /// app keeps handing the mock in.
  func testASettlementStillPendingAfterTheHandInIsStartedAgainOnce() async throws {
    let settling = SettlingTransport.view(.finished, settling: true)
    let transport = SettlingTransport(
      reads: [SettlingTransport.view(.running)] + Array(repeating: settling, count: 20)
        + [SettlingTransport.view(.finished, settling: false)],
      handIn: settling)
    let run = try await open(transport)

    await run.finish()
    await run.follow()

    XCTAssertEqual(run.view?.settling, false)
    let finishes = await transport.finishes
    XCTAssertEqual(finishes, 2, "The tap, then one nudge")
  }

  /// Fails when See result, pressed on a mock still being graded, is followed by another hand-in.
  func testSeeResultOnAHandedInMockIsItsOneNudge() async throws {
    let handedIn = SettlingTransport.view(.handedIn, settling: true)
    let transport = SettlingTransport(
      reads: [handedIn] + Array(repeating: handedIn, count: 20)
        + [SettlingTransport.view(.finished, settling: false)],
      handIn: handedIn)
    let run = try await open(transport)

    await run.finish()
    await run.follow()

    XCTAssertEqual(run.view?.status, .finished)
    let finishes = await transport.finishes
    XCTAssertEqual(finishes, 1)
  }

  /// Fails when the earned screens show before what the mock earned is recorded, or the week's
  /// rings come after the other screens instead of first, as a completion story orders them.
  func testWhatTheMockEarnedWaitsForItsSettlementWithTheWeekFirst() async throws {
    let transport = SettlingTransport(
      reads: [SettlingTransport.view(.finished, settling: true)],
      handIn: SettlingTransport.view(.finished, settling: false))
    let run = try await open(transport)

    XCTAssertEqual(run.view?.earned(finishing: nil), [])

    await run.finish()

    XCTAssertEqual(
      run.view?.earned(finishing: nil).map(\.screen), ["week", "level"],
      "The week's rings, then the level reached")
  }

  /// Fails when the plan's offer is missing while the mock settles, can be pressed before the plan
  /// can change, or a Continue stands in its place to be pressed by mistake.
  func testThePlanOfferShowsWhileSettlingAndCanBePressedOnceSettled() async throws {
    try await readsWhatVoiceOverReads()
    let settled = SettlingTransport.view(.finished, adapt: true)
    let transport = SettlingTransport(
      reads: [SettlingTransport.view(.finished, settling: true, adapt: true), settled],
      handIn: settled)
    let (run, window) = try await showResult(transport)

    try await activate("Continue", in: window)
    // SwiftUI can draw the bar's answers a pass before a new step's list fills its rows.
    try await waitForTestCondition("The offer didn't wait unpressable: \(spoken(in: window))") {
      self.spoken(in: window).contains("Your preparation")
        && self.waitsUnpressable("Skip them", in: window)
        && self.waitsUnpressable("Keep them", in: window)
    }
    XCTAssertFalse(spoken(in: window).contains("Continue"), "A Continue stood in for the offer")

    await run.follow()
    try await activate("Skip them", in: window)

    try await waitForTestCondition("Skip them didn't ask for the change") {
      await transport.planChanges == 1
    }
  }

  /// Fails when a Continue pressed while the mock settles runs past the offer the settled report
  /// brings, or answers it.
  func testAContinuePressedWhileSettlingNeverPassesAnOffer() async throws {
    try await readsWhatVoiceOverReads()
    let settled = SettlingTransport.view(.finished, adapt: true)
    let transport = SettlingTransport(
      reads: [SettlingTransport.view(.finished, settling: true), settled], handIn: settled)
    let (run, window) = try await showResult(transport)

    try await pressQueuedContinue(in: window)
    await run.follow()

    try await waitForTestCondition("The offer didn't show: \(spoken(in: window))") {
      self.spoken(in: window).contains("Skip 3 lessons you already know?")
    }
    try await Task.sleep(for: .milliseconds(300))
    XCTAssertTrue(spoken(in: window).contains("Skip them"), "Continue ran past the offer")
    let planChanges = await transport.planChanges
    XCTAssertEqual(planChanges, 0, "Continue answered the offer")
  }

  /// Fails when a Continue pressed while the mock settles, with nothing earned to show after it,
  /// leaves the learner on a report they already asked to leave.
  func testAQueuedContinueWithNothingEarnedLeaves() async throws {
    try await readsWhatVoiceOverReads()
    let settled = SettlingTransport.view(.finished, earns: false)
    let transport = SettlingTransport(
      reads: [SettlingTransport.view(.finished, settling: true), settled], handIn: settled)
    let (run, window) = try await showResult(transport, presented: true)

    try await pressQueuedContinue(in: window)
    await run.follow()

    try await waitForTestCondition("The report didn't close") {
      window.rootViewController?.presentedViewController == nil
    }
  }

  /// Moves to the report's last step, the plan, and presses its Continue while the mock settles.
  private func pressQueuedContinue(in window: UIWindow) async throws {
    try await activate("Continue", in: window)
    try await waitForTestCondition("The plan step didn't open: \(spoken(in: window))") {
      self.spoken(in: window).contains("Your preparation")
    }
    try await activate("Continue", in: window)
    try await waitForTestCondition("Continue didn't wait: \(spoken(in: window))") {
      self.accessibilityElements(in: window).contains {
        $0.accessibilityLabel == "Continue" && $0.accessibilityValue == "In progress"
      }
    }
  }

  /// Shown but not pressable, and not busy as a pressed button is.
  private func waitsUnpressable(_ label: String, in window: UIWindow) -> Bool {
    accessibilityElements(in: window).contains {
      $0.accessibilityLabel == label && $0.accessibilityTraits.contains(.notEnabled)
        && $0.accessibilityValue != "In progress"
    }
  }

  private func showResult(
    _ transport: SettlingTransport, presented: Bool = false
  ) async throws -> (MockRun, UIWindow) {
    let dependencies = AppDependencies.hosted(transport: transport)
    let run = MockRun(
      store: dependencies.examStore, blockId: SettlingTransport.blockId, defaults: ownDefaults(),
      pace: Self.pace)
    await run.mock.load()
    let window = try show(
      SettlingResult(run: run, presented: presented)
        .appDependencies(dependencies)
        .environment(AppRouter())
        .zoonkStyles())
    try await waitForTestCondition("The report didn't open: \(spoken(in: window))") {
      self.spoken(in: window).contains("Back")
    }
    return (run, window)
  }

  private func open(_ transport: SettlingTransport) async throws -> MockRun {
    let store = ExamStore(
      api: ExamAPI(
        clients: APIClientFactory(
          baseURL: URL(string: "https://api.zoonk.test")!, transport: transport)),
      cache: AppCache(session: .preview(account: .settlingFixture)))
    let run = MockRun(
      store: store, blockId: SettlingTransport.blockId, defaults: ownDefaults(), pace: Self.pace)
    await run.mock.load()
    run.adopt(try XCTUnwrap(run.view))
    return run
  }
}

/// The report as the mock screen shows it, following the run's reads; `presented` opens it over
/// another page, as a task opens, so leaving it closes it.
private struct SettlingResult: View {
  let run: MockRun
  let presented: Bool
  @State private var isShown = true

  var body: some View {
    if presented {
      Color.clear.sheet(isPresented: $isShown) { report }
    } else {
      report
    }
  }

  private var report: some View {
    NavigationStack {
      if let view = run.view {
        MockResultView(run: run, view: view)
      }
    }
  }
}

/// Answers the mock's reads in order (the last one repeats) and its hand-ins with `handIn`.
private actor SettlingTransport: ClientTransport {
  enum Status: String {
    case running, handedIn, finished
  }

  static let blockId = "01a18235-e60e-7dbb-a938-b0ae54987c58"

  private let reads: [String]
  private let handIn: String
  private(set) var gets = 0
  private(set) var finishes = 0
  private(set) var planChanges = 0

  init(reads: [String], handIn: String) {
    self.reads = reads
    self.handIn = handIn
  }

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    let json: HTTPFields = [.contentType: "application/json"]

    switch operationID {
    case "getMock":
      gets += 1
      return (
        HTTPResponse(status: .ok, headerFields: json), HTTPBody(reads[min(gets, reads.count) - 1])
      )
    case "finishMock":
      finishes += 1
      return (
        HTTPResponse(status: .ok, headerFields: json),
        HTTPBody(#"{"status":"finished","mock":\#(handIn)}"#)
      )
    case "adaptPlanFromMock":
      planChanges += 1
      throw URLError(.notConnectedToInternet)
    default:
      throw URLError(.notConnectedToInternet)
    }
  }

  /// A one-section mock; settled, it reached a level and drew the week's rings unless it `earns`
  /// nothing. With `adapt`, it offers to skip 3 lessons.
  static func view(
    _ status: Status, settling: Bool = false, adapt: Bool = false, earns: Bool = true
  ) -> String {
    let result =
      status == .finished
      ? """
      {"areas": [], "blank": 0, "calibration": null, "coherence": null, "correct": 7, "irt": null,
       "minutesUsed": 20, "movedTopics": null, "net": null, "plannedMinutes": 30, "points": null,
       "preparation": \(settling ? "null" : #"{"after": 0.5, "before": 0.4}"#), "previous": null,
       "scoring": "raw", "topics": [], "total": 10, "unansweredAtTimeout": 0}
      """
      : "null"
    let earned = status == .finished && !settling && earns
    let reached =
      earned
      ? #"{"energy": null, "level": {"brainPower": 120, "color": "white", "level": 2}}"#
      : #"{"energy": null, "level": null}"#
    let days = (1...7).map {
      #"{"date": "2026-12-\#(String(format: "%02d", 13 + $0))", "studied": \#($0 == 2)}"#
    }
    .joined(separator: ",")
    let week =
      earned
      ? #"{"id": "week:2026-12-15", "kind": "week", "days": [\#(days)], "reminder": null, "today": "2026-12-15"}"#
      : "null"

    return """
      {
        "adapt": \(adapt ? #"{"skip": {"lessons": 3, "topics": ["Fractions"]}}"# : "null"),
        "blockId": "\(blockId)", "brainPower": 0,
        "breakUntil": null, "canMove": false, "ceremony": null, "certificates": [], "checklist": [],
        "current": null, "date": "2026-12-15", "day": null,
        "essays": [], "examDocument": "notice", "examName": "Sample Exam", "examQuestions": null,
        "fullLength": true, "goalId": "44444444-4444-4444-8444-444444444444", "leftOut": [],
        "minutes": 30, "missionMoment": null, "mistakes": [], "mockId": null, "number": 1,
        "passMarks": null, "practiceAvailable": false,
        "planItemId": null, "purpose": "practice", "questions": 10,
        "reached": \(reached), "result": \(result), "reusedQuestions": 0,
        "review": [], "scoreNotes": {"counts": "rightAnswers", "noticeScoring": null, "relative": false, "scale": null},
        "scoring": "raw", "scoringNote": null,
        "sections": [
          {"breakAfterMinutes": null, "colorKey": "general", "essays": 0, "index": 0, "minutes": 30,
           "name": "Part 1", "navigation": null, "questions": 10,
           "status": "\(status == .running ? "current" : "done")", "tools": null}
        ],
        "sessionId": null, "settling": \(settling), "shape": {"area": null, "day": 1, "kind": "full"},
        "sizeSource": {
          "formats": null, "material": false, "pastEdition": null, "questions": "notice",
          "subjects": null, "time": "notice"
        },
        "speaking": null, "startTime": null, "status": "\(status.rawValue)", "timeZone": "UTC",
        "trueFalseLabels": "trueFalse", "verdict": null, "week": \(week)
      }
      """
  }
}

extension CurrentAccount {
  fileprivate static let settlingFixture = CurrentAccount(
    account: AccountAccess(
      deletion: AccountDeletionRequirements(hasAppleAccount: false), subscription: nil),
    user: AccountUser(
      email: "learner@zoonk.test", id: "settling-learner", image: nil, name: "Learner",
      username: "learner"))
}
