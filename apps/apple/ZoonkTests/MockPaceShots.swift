import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

/// Review pictures of the mock runner's pace, written only on demand:
/// `TEST_RUNNER_ZOONK_SHOTS=<folder> TEST_RUNNER_ZOONK_LAYOUT_CAPTURE=1 make -C apps/apple test
/// ONLY_TESTING=ZoonkTests/MockPaceShots`. Ten questions at two minutes each, ten minutes in: on
/// pace at six answered, two to speed up. Without a pace, the runner draws what it did before it.
/// With a hardware keyboard, Not sure and Next show their keys.
@MainActor
final class MockPaceShots: XCTestCase {
  func testWritesPictures() async throws {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write them")
    }

    let folder = URL(fileURLWithPath: path)
    let shots: [(String, Int, Bool, Bool, Bool)] = [
      ("mock-on-pace", 6, true, false, false), ("mock-speed-up", 2, true, false, false),
      ("mock-speed-up-dark", 2, true, true, false), ("mock-on-pace-no-pace", 6, false, false, false),
      ("mock-speed-up-no-pace", 2, false, false, false),
      ("mock-speed-up-dark-no-pace", 2, false, true, false),
      ("mock-on-pace-keyboard", 6, true, false, true),
    ]

    for (name, answered, paced, dark, keyboard) in shots {
      let store = ExamStore(
        api: ExamAPI(
          clients: APIClientFactory(
            baseURL: URL(string: "https://api.zoonk.test")!,
            transport: PacedTransport(answered: answered, paced: paced))),
        cache: AppCache(session: .preview(account: .paceShotsLearner)))
      let run = MockRun(store: store, blockId: PacedTransport.blockId, defaults: ownDefaults())
      await run.mock.load()
      let view = try XCTUnwrap(run.view)
      let current = try XCTUnwrap(view.current)
      run.adopt(view)
      let window = try show(
        NavigationStack {
          MockRunnerView(run: run, view: view, current: current)
        }
        .environment(store)
        .appDependencies(.hosted())
        .environment(AppRouter())
        .environment(\.hasHardwareKeyboard, keyboard)
        .zoonkStyles())
      window.overrideUserInterfaceStyle = dark ? .dark : .light
      try await waitForLayout(in: window)
      try await Task.sleep(for: .seconds(2))
      try writeRender(scenario: name, named: name, in: folder)
      window.isHidden = true
      run.queue.stop()
    }
  }
}

private struct PacedTransport: ClientTransport {
  static let blockId = "01a18235-e60e-7dbb-a938-b0ae54987c59"

  let answered: Int
  let paced: Bool

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    guard operationID == "getMock" else { return (HTTPResponse(status: .noContent), nil) }

    return (
      HTTPResponse(status: .ok, headerFields: [.contentType: "application/json"]), HTTPBody(json)
    )
  }

  private var json: String {
    let ids = (0..<10).map { String(format: "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1c%02d", $0) }
    let questions = ids.enumerated().map { index, id in
      """
      {"area":"Mathematics","context":null,"entry":null,"format":"multipleChoice","image":null,"itemId":"\(id)","number":\(index + 1),"options":["2","3","4"],"question":"What is \(index) + 1?","select":null,"set":null,"skillId":"33333333-3333-4333-8333-333333333333","unit":null,"visual":null}
      """
    }.joined(separator: ",")
    let drafts = ids.prefix(answered).map {
      #"{"answer":{"selectedIndex":0},"durationMs":120000,"flagged":false,"itemId":"\#($0)"}"#
    }.joined(separator: ",")
    let format = ISO8601DateFormatter()
    format.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    let pace =
      paced
      ? #"{"essaySeconds":0,"questionSeconds":120,"startedAt":"\#(format.string(from: .now.addingTimeInterval(-600)))"}"#
      : "null"
    let deadline = format.string(from: .now.addingTimeInterval(3600))

    return """
      {
        "adapt": null, "blockId": "\(Self.blockId)", "brainPower": 0,
        "breakUntil": null, "canMove": false, "ceremony": null, "certificates": [], "checklist": [],
        "current": {"changedItemIds":[],"changesLeft":null,"deadline":"\(deadline)","drafts":[\(drafts)],"kind":null,"pace":\(pace),"plays":[],"questionTotal":10,"questions":[\(questions)],"resume":\(answered),"section":0},
        "date": "2026-10-29", "day": null,
        "essays": [], "examDocument": "notice", "examName": "ENEM", "examQuestions": null,
        "fullLength": true, "goalId": "44444444-4444-4444-8444-444444444444", "leftOut": [],
        "minutes": 70, "missionMoment": null, "mistakes": [], "mockId": null, "number": 3, "passMarks": null,
        "practiceAvailable": false,
        "planItemId": null, "purpose": "practice", "questions": 10,
        "reached": {"energy": null, "level": null}, "result": null, "reusedQuestions": 0,
        "review": [], "scoreNotes": {"counts": "rightAnswers", "noticeScoring": null, "relative": false, "scale": null},
        "scoring": "raw", "scoringNote": null,
        "sections": [
          {
            "breakAfterMinutes": null, "colorKey": "general", "essays": 0, "index": 0, "minutes": 70, "name": "Mathematics",
            "navigation": null, "questions": 10, "status": "current", "tools": null
          }
        ],
        "sessionId": null, "settling": false, "shape": {"area": null, "day": 1, "kind": "full"},
        "sizeSource": {
          "formats": null, "material": false, "pastEdition": null, "questions": "notice",
          "subjects": null, "time": "notice"
        },
        "speaking": null, "startTime": null, "status": "running", "timeZone": "UTC",
        "trueFalseLabels": "trueFalse", "verdict": null
      }
      """
  }
}

extension CurrentAccount {
  fileprivate static let paceShotsLearner = CurrentAccount(
    account: AccountAccess(
      deletion: AccountDeletionRequirements(hasAppleAccount: false), subscription: nil),
    user: AccountUser(
      email: "learner@zoonk.test", id: "pace-shots-learner", image: nil, name: "Learner",
      username: "learner"))
}
