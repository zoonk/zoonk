import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

/// On-demand review pictures of every result drawn as steps: each call kind, fresh and reopened,
/// with the buddy's panel it opens, and a mock's result, at a phone's and an iPad's width, at large
/// text and in dark mode. Run with `ZOONK_CALLS_CAPTURE` set to a folder and layout capture on; the
/// suite skips it.
@MainActor
final class ResultStepsPictures: XCTestCase {
  private enum Size: String, CaseIterable {
    case phone
    case phoneLarge = "phone-large"
    case phoneDark = "phone-dark"
    case ipad
    case wide

    var frame: CGRect {
      switch self {
      case .phone, .phoneLarge, .phoneDark: CGRect(x: 0, y: 0, width: 390, height: 844)
      case .ipad: CGRect(x: 0, y: 0, width: 1032, height: 1376)
      case .wide: CGRect(x: 0, y: 0, width: 1376, height: 1032)
      }
    }
  }

  func testResultStepsPictures() async throws {
    guard ProcessInfo.processInfo.environment["ZOONK_CALLS_CAPTURE"] != nil else {
      throw XCTSkip("On-demand review pictures")
    }
    try await readsWhatVoiceOverReads()

    let calls: [(String, String, Bool, [String])] = [
      (
        "practice", CallFixtures.practiceCall, true,
        ["What went well", "To improve", "Continue", "Continue"]
      ),
      (
        "practice-reopened", CallFixtures.practiceCall, false,
        ["What went well", "To improve", "Continue"]
      ),
      ("boss", CallFixtures.bossCall, false, ["What went well", "To improve", "Continue"]),
      (
        "boss-locked",
        CallFixtures.bossCall.replacingOccurrences(
          of: #""locked": false"#, with: #""locked": true"#),
        false, []
      ),
      ("speaking-mock", CallFixtures.speakingMock, false, ["Continue", "Continue"]),
      ("exam-task", CallFixtures.examTask, false, ["Continue"]),
    ]

    for (name, json, fresh, walk) in calls {
      let conversation = try JSONDecoder().decode(LanguageConversation.self, from: Data(json.utf8))
      for size in name == "practice-reopened"
        ? Size.allCases : [.phone, .phoneLarge, .phoneDark, .ipad]
      {
        try await capture(name, size: size, walk: walk, returns: fresh) {
          ConversationResultView(
            conversation: conversation,
            day: fresh
              ? DayResult(
                ceremony: nil, certificates: [], missionMoment: nil,
                reached: DayResult.Reached(energy: 60, level: nil)) : nil,
            onStartedAgain: { _ in })
        }
      }
    }

    // The buddy's panel from each kind of call, before anything is asked and with a turn to
    // restore.
    let panels: [(String, TutorScope.CallTopic, [TutorSuggestion])] = [
      (
        "call", .call,
        TutorSuggestion.call(hasFeedback: true, missedGoal: true, betterWay: true, word: "cuenta")
      ),
      ("speaking-mock", .speakingMock, TutorSuggestion.speaking(graded: true)),
      ("task", .task, TutorSuggestion.speaking(graded: true)),
    ]
    for (name, topic, suggestions) in panels {
      for asked in [false, true] {
        let scope = TutorScope.call(
          callId: Self.callID, topic: topic, goalId: CallFixtures.goalID, suggestions: suggestions)
        for size in [Size.phone, .phoneLarge, .phoneDark] {
          try await capture(
            "panel-\(name)\(asked ? "-asked" : "")", size: size, walk: [], returns: false,
            dependencies: .hosted(transport: CallThreadTransport(asked: asked)), navigation: false
          ) {
            TutorPanel(scope: scope)
          }
        }
      }
    }

    // A mock's result as it's handed in, while what it earned is still being recorded, then settled.
    for settling in [false, true] {
      let dependencies = AppDependencies.hosted(transport: MockResultTransport(settling: settling))
      let run = MockRun(
        store: dependencies.examStore, blockId: MockResultTransport.blockId,
        defaults: try XCTUnwrap(UserDefaults(suiteName: "result-steps-pictures")))
      await run.mock.load()
      let view = try XCTUnwrap(run.view)
      for size in Size.allCases {
        try await capture(
          settling ? "mock-settling" : "mock", size: size, walk: ["Continue", "Continue"],
          returns: false, dependencies: dependencies
        ) {
          MockResultView(run: run, view: view)
        }
      }

      if settling {
        for size in Size.allCases {
          try await capture(
            "mock-checking", size: size, walk: [], returns: false, dependencies: dependencies
          ) {
            MockScorePendingView(run: run)
          }
        }
      }
    }
  }

  private func capture(
    _ name: String, size: Size, walk: [String], returns: Bool,
    dependencies: AppDependencies = .hosted(), navigation: Bool = true,
    @ViewBuilder _ screen: () -> some View
  ) async throws {
    await dependencies.learnerSummaryStore.summary.load()
    let window = try show(
      Group {
        if navigation {
          NavigationStack { screen() }
        } else {
          screen()
        }
      }
      .appDependencies(dependencies)
      .environment(AppRouter())
      .zoonkStyles())
    defer { window.isHidden = true }
    window.frame = size.frame
    window.rootViewController?.traitOverrides.horizontalSizeClass =
      size.frame.width > 700 ? .regular : .compact
    window.rootViewController?.traitOverrides.verticalSizeClass =
      size.frame.height > 700 ? .regular : .compact
    window.rootViewController?.traitOverrides.preferredContentSizeCategory =
      size == .phoneLarge ? .accessibilityLarge : .large
    window.overrideUserInterfaceStyle = size == .phoneDark ? .dark : .light
    try await waitForLayout(in: window)
    try await settle()

    var step = 1
    try save("\(name)-\(size.rawValue)-\(step)")
    for label in walk {
      guard try await press(label, in: window) else { break }
      step += 1
      try await settle()
      try save("\(name)-\(size.rawValue)-\(step)")
    }

    if returns, try await press("Back", in: window) {
      try await settle()
      try save("\(name)-\(size.rawValue)-back")
    }
  }

  private func settle() async throws {
    try await Task.sleep(for: .milliseconds(600))
  }

  private func save(_ name: String) throws {
    let path = try XCTUnwrap(ProcessInfo.processInfo.environment["ZOONK_CALLS_CAPTURE"])
    XCTAssertTrue(LayoutCapture.isOn, "Capture runner must pass -ZOONK_LAYOUT_CAPTURE 1")
    try writeRender(
      scenario: name, named: name, in: URL(fileURLWithPath: path, isDirectory: true))
  }

  /// Presses the enabled control VoiceOver reads as `label`, if the screen has one.
  private func press(_ label: String, in window: UIWindow) async throws -> Bool {
    let ready = accessibilityElements(in: window).last {
      $0.accessibilityLabel == label && $0.isAccessibilityElement
        && !$0.accessibilityTraits.contains(.notEnabled)
        && $0.accessibilityTraits.contains(.button)
    }
    guard let ready else { return false }
    return ready.accessibilityActivate()
  }

  private static let callID = "11111111-1111-4111-8111-111111111111"
}

/// Serves one finished mock with a score, its review and a plan question.
private struct MockResultTransport: ClientTransport {
  static let blockId = "01a18235-e60e-7dbb-a938-b0ae54987c58"

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    guard operationID == "getMock" else { throw URLError(.notConnectedToInternet) }
    return (
      HTTPResponse(status: .ok, headerFields: [.contentType: "application/json"]),
      HTTPBody(json)
    )
  }

  var settling = false

  /// Settling, the preparation is still to come; the plan's question is there from the hand-in.
  private var json: String {
    settling
      ? Self.settled
        .replacingOccurrences(
          of: #""preparation": {"after": 0.62, "before": 0.48}"#, with: #""preparation": null"#
        )
        .replacingOccurrences(of: #""settling": false"#, with: #""settling": true"#)
      : Self.settled
  }

  private static let settled = """
    {
      "adapt": {"skip": {"lessons": 3, "topics": ["Pretérito indefinido"]}},
      "blockId": "\(blockId)", "brainPower": 60,
      "breakUntil": null, "canMove": false, "ceremony": null, "certificates": [], "checklist": [],
      "current": null, "date": "2026-10-29", "day": null,
      "essays": [], "examDocument": "notice", "examName": "DELE B1", "examQuestions": null,
      "fullLength": true, "goalId": "44444444-4444-4444-8444-444444444444", "leftOut": [],
      "minutes": 30, "missionMoment": null, "mistakes": [], "mockId": null, "number": 2,
      "passMarks": null, "practiceAvailable": false,
      "planItemId": null, "purpose": "practice", "questions": 60,
      "reached": {"energy": null, "level": null},
      "result": {
        "areas": [
          {"colorKey": "languages", "correct": 21, "name": "Reading", "score": null,
           "secondsPerQuestion": 50, "targetSecondsPerQuestion": null, "total": 25},
          {"colorKey": "general", "correct": 12, "name": "Listening", "score": null,
           "secondsPerQuestion": 40, "targetSecondsPerQuestion": null, "total": 25}
        ],
        "blank": 0, "calibration": null, "coherence": null, "correct": 41, "irt": null,
        "minutesUsed": 28, "movedTopics": null,
        "net": {"blank": 0, "max": 60, "net": 41, "partial": 0, "penalty": 0, "right": 41, "wrong": 19},
        "plannedMinutes": 30, "points": null, "scoring": "net",
        "preparation": {"after": 0.62, "before": 0.48}, "previous": 32,
        "topics": [], "total": 60, "unansweredAtTimeout": 0
      },
      "reusedQuestions": 0,
      "review": [
        {"area": "Listening", "citation": null, "context": null, "correctAnswer": "El martes",
         "explanation": "The speaker says “el martes que viene”.", "format": "multipleChoice",
         "itemId": "item-1", "learnerAnswer": "El lunes", "number": 31, "outcome": "wrong",
         "question": "¿Cuándo es la cita?", "section": 0, "set": null, "total": null,
         "unsure": false}
      ],
      "scoreNotes": {"counts": "points", "noticeScoring": null, "relative": false, "scale": null},
      "scoring": "net", "scoringNote": null,
      "sections": [
        {"breakAfterMinutes": null, "colorKey": "general", "essays": 0, "index": 0, "minutes": 30,
         "name": "Part 1", "navigation": null, "questions": 60, "status": "done", "tools": null}
      ],
      "sessionId": null, "settling": false, "shape": {"area": null, "day": 1, "kind": "full"},
      "sizeSource": {"formats": null, "material": false, "pastEdition": null, "questions": "notice",
                     "subjects": null, "time": "notice"},
      "speaking": null, "startTime": null, "status": "finished", "timeZone": "UTC",
      "trueFalseLabels": "trueFalse",
      "verdict": {"strongest": "Reading", "weakest": "Listening"}
    }
    """
}

/// Answers a call's buddy thread: empty, or with one question already answered.
private struct CallThreadTransport: ClientTransport {
  let asked: Bool

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    guard operationID == "getLanguageConversationQuestionThread" else {
      throw URLError(.notConnectedToInternet)
    }
    return (
      HTTPResponse(status: .ok, headerFields: [.contentType: "application/json"]),
      HTTPBody(asked ? Self.thread : "null")
    )
  }

  private static let thread = """
    {
      "hasMore": false, "id": "55555555-5555-4555-8555-555555555555", "lessonId": null,
      "nextCursor": null,
      "questions": [
        {
          "answer": "You asked for the coffee and the price, but not for the bill. Next time, try “¿Me trae la cuenta, por favor?” when you're ready to go.",
          "context": {"kind": "call"}, "createdAt": "2026-12-05T10:00:00.000Z",
          "id": "66666666-6666-4666-8666-666666666666", "planChange": null,
          "question": "Why didn't I get every goal across?", "status": "completed",
          "toolOffer": null, "updatedAt": "2026-12-05T10:00:05.000Z"
        }
      ]
    }
    """
}
