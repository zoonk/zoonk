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
        "practice", Self.practiceCall, true,
        ["What went well", "To improve", "Continue", "Continue"]
      ),
      (
        "practice-reopened", Self.practiceCall, false, ["What went well", "To improve", "Continue"]
      ),
      ("boss", Self.bossCall, false, ["What went well", "To improve", "Continue"]),
      (
        "boss-locked",
        Self.bossCall.replacingOccurrences(of: #""locked": false"#, with: #""locked": true"#),
        false, []
      ),
      ("speaking-mock", Self.speakingMock, false, ["By criterion", "Work on this first"]),
      ("exam-task", Self.examTask, false, ["Work on this first"]),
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
          callId: Self.callID, topic: topic, goalId: Self.goalID, suggestions: suggestions)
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

    let dependencies = AppDependencies.hosted(transport: MockResultTransport())
    let run = MockRun(
      store: dependencies.examStore, blockId: MockResultTransport.blockId,
      defaults: try XCTUnwrap(UserDefaults(suiteName: "result-steps-pictures")))
    await run.mock.load()
    let view = try XCTUnwrap(run.view)
    for size in Size.allCases {
      try await capture(
        "mock", size: size, walk: ["Continue", "Continue"], returns: false,
        dependencies: dependencies
      ) {
        MockResultView(run: run, view: view)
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

  /// The key window's picture and layout capture, as `<name>.png` and `.json` in the folder.
  private func save(_ name: String) throws {
    let path = try XCTUnwrap(ProcessInfo.processInfo.environment["ZOONK_CALLS_CAPTURE"])
    XCTAssertTrue(LayoutCapture.isOn, "Capture runner must pass -ZOONK_LAYOUT_CAPTURE 1")
    let folder = URL(fileURLWithPath: path, isDirectory: true)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let capture = LayoutCaptureWriter.capture(
      scenario: name, screen: name, picture: folder.appending(path: "\(name).png"))
    try JSONSerialization.data(withJSONObject: capture, options: [.sortedKeys, .prettyPrinted])
      .write(to: folder.appending(path: "\(name).json"))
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

  // MARK: - Fixtures

  private static let goalID = "44444444-4444-4444-8444-444444444444"
  private static let callID = "11111111-1111-4111-8111-111111111111"

  private static let practiceCall = """
    {
      "challenge": null,
      "character": {"name": "Lucía", "place": "Madrid", "role": "Barista"},
      "exam": null, "examTask": null, "goalId": "\(goalID)",
      "hints": ["¿Me pone…?"], "id": "11111111-1111-4111-8111-111111111111",
      "kind": "practice", "level": "A2", "locked": false, "minutes": 5,
      "objectives": [
        {"description": "Order a coffee with milk", "label": "Pedir un café con leche", "met": true},
        {"description": "Ask how much it is", "label": "Preguntar el precio", "met": true},
        {"description": "Ask for the bill", "label": "Pedir la cuenta", "met": false}
      ],
      "openingLine": "¡Hola! ¿Qué te pongo?",
      "result": {
        "brainPower": 30, "passed": true, "spokenSeconds": 180, "stars": 2,
        "feedback": {
          "kind": "call", "encouragement": "Nice work.",
          "improve": {
            "said": "Quiero un café con leche.",
            "better": "¿Me pone un café con leche, por favor?",
            "why": "“¿Me pone…?” is how people order at a café in Spain."
          },
          "pronunciation": [
            {"word": "cuenta", "respelling": "KWEN-tah", "tip": "Say “ue” as one quick sound."}
          ],
          "wentWell": ["¿Cuánto es?", "Gracias, muy amable."]
        }
      },
      "situation": "Ordering at a café", "status": "completed", "targetLanguage": "es",
      "title": "Coffee in Madrid", "unit": null
    }
    """

  private static let bossCall = """
    {
      "challenge": "boss",
      "character": {"name": "Marta", "place": "Sevilla", "role": "Receptionist"},
      "exam": null, "examTask": null, "goalId": "\(goalID)",
      "hints": [], "id": "22222222-2222-4222-8222-222222222222",
      "kind": "checkpoint", "level": "A2", "locked": false, "minutes": 5,
      "objectives": [
        {"description": "Give your name", "label": "Decir tu nombre", "met": true},
        {"description": "Ask for a quiet room", "label": "Pedir una habitación tranquila", "met": false}
      ],
      "openingLine": "Buenas tardes.",
      "result": {
        "brainPower": 20, "passed": false, "spokenSeconds": 120, "stars": 1,
        "feedback": {
          "kind": "call", "encouragement": "Keep going.", "improve": null,
          "pronunciation": [], "wentWell": ["Me llamo Ana."]
        }
      },
      "situation": "Checking in at a hotel", "status": "completed", "targetLanguage": "es",
      "title": "Checking in", "unit": null
    }
    """

  private static let speakingMock = """
    {
      "challenge": null,
      "character": {"name": "Examiner", "place": "London", "role": "Examiner"},
      "exam": "ielts", "examTask": null, "goalId": "\(goalID)",
      "hints": [], "id": "33333333-3333-4333-8333-333333333333",
      "kind": "speakingMock", "level": "B2", "locked": false, "minutes": 12,
      "objectives": [], "openingLine": "Good morning.",
      "result": {
        "brainPower": 40, "passed": true, "spokenSeconds": 600, "stars": 0,
        "feedback": {
          "kind": "speakingMock", "exam": "ielts", "focus": "lexicalResource",
          "overall": {"bandLow": 6.0, "bandHigh": 6.5},
          "criteria": [
            {"criterion": "fluencyCoherence", "bandLow": 6.5, "bandHigh": 6.5,
             "evidence": "You kept going with few pauses.", "tip": "Link ideas with “so” and “because”."},
            {"criterion": "lexicalResource", "bandLow": 5.5, "bandHigh": 6.0,
             "evidence": "You repeated “good” and “nice” often.", "tip": "Swap one plain word per answer."},
            {"criterion": "grammar", "bandLow": 6.0, "bandHigh": 6.0,
             "evidence": "Mostly simple sentences.", "tip": "Try one “if” sentence per answer."},
            {"criterion": "pronunciation", "bandLow": 6.5, "bandHigh": 7.0,
             "evidence": "Clear and easy to follow.", "tip": "Stress the key word in each sentence."}
          ]
        }
      },
      "situation": "IELTS speaking", "status": "completed", "targetLanguage": "en",
      "title": "IELTS speaking mock", "unit": null
    }
    """

  private static let examTask = """
    {
      "challenge": null,
      "character": {"name": "Examinadora", "place": "Madrid", "role": "Examiner"},
      "exam": null, "goalId": "\(goalID)",
      "examTask": {
        "exam": "dele", "language": "es", "level": "B1",
        "paper": "Expresión e interacción orales", "source": "Instituto Cervantes",
        "title": "DELE B1",
        "card": {"instructions": [], "photos": [], "prompts": [], "summary": "A photo of a market",
                 "table": null, "text": null},
        "criteria": [
          {"display": "band", "halfBands": false, "key": "coherence", "levelBand": 2,
           "levelMark": 2, "maxBand": 3, "name": "Coherencia", "points": null, "sound": false,
           "voiceOnly": false},
          {"display": "band", "halfBands": false, "key": "fluency", "levelBand": 2,
           "levelMark": 2, "maxBand": 3, "name": "Fluidez", "points": null, "sound": true,
           "voiceOnly": true},
          {"display": "band", "halfBands": false, "key": "accuracy", "levelBand": 2,
           "levelMark": 2, "maxBand": 3, "name": "Corrección", "points": null, "sound": false,
           "voiceOnly": false}
        ],
        "cues": [], "nextTask": "dele-b1-3", "number": 2, "sectionId": null,
        "task": {"key": "dele-b1-2", "minutes": {"max": 3, "min": 2}, "mode": "monologue",
                 "name": "Describir una fotografía", "options": 1, "prepMinutes": 0,
                 "prepShared": null, "role": "examiner", "stimulus": "photos"},
        "taskCount": 4
      },
      "hints": [], "id": "44444444-1111-4111-8111-111111111111",
      "kind": "examSpeaking", "level": "B1", "locked": false, "minutes": 3,
      "objectives": [], "openingLine": "Describe la foto.",
      "result": {
        "brainPower": 25, "passed": true, "spokenSeconds": 150, "stars": 0,
        "feedback": {
          "kind": "examSpeaking", "brief": false, "heard": true, "focus": "accuracy",
          "criteria": [
            {"criterion": "coherence", "bandLow": 2, "bandHigh": 2, "standing": "at",
             "estimate": {"display": "band", "low": 2, "high": 2, "max": 3},
             "evidence": "You described the photo in order.", "tip": "Add one sentence on how it feels."},
            {"criterion": "fluency", "bandLow": 2, "bandHigh": 2, "standing": "at",
             "estimate": {"display": "band", "low": 2, "high": 2, "max": 3},
             "evidence": "Few long pauses.", "tip": "Keep going when you look for a word."},
            {"criterion": "accuracy", "bandLow": 1, "bandHigh": 2, "standing": "near",
             "estimate": {"display": "band", "low": 1, "high": 2, "max": 3},
             "evidence": "“Hay mucho gente” needed “mucha”.", "tip": "Check the ending of words before nouns."}
          ]
        }
      },
      "situation": "Describe a photo", "status": "completed", "targetLanguage": "es",
      "title": "Describir una fotografía", "unit": null
    }
    """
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
      HTTPBody(Self.json)
    )
  }

  private static let json = """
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
      "scoreNotes": {"noticeScoring": null, "relative": false, "scale": null},
      "scoring": "net", "scoringNote": null,
      "sections": [
        {"breakAfterMinutes": null, "colorKey": "general", "essays": 0, "index": 0, "minutes": 30,
         "name": "Part 1", "navigation": null, "questions": 60, "status": "done", "tools": null}
      ],
      "sessionId": null, "shape": {"area": null, "day": 1, "kind": "full"},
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
