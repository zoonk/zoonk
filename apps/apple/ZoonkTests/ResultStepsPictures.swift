import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

/// On-demand review pictures of every result drawn as steps: each call kind, fresh and reopened,
/// with the buddy's panel it opens, and a mock's result, at a phone's and an iPad's width, at large
/// text and in dark mode. Run with `ZOONK_CALLS_CAPTURE` set to a folder and layout capture on; the
/// suite skips it. Set `ZOONK_CALLS_PICTURES` to comma-separated scenario names for retakes.
@MainActor
final class ResultStepsPictures: XCTestCase {
  private let pictures = ProcessInfo.processInfo.environment["ZOONK_CALLS_PICTURES"]
    .map { Set($0.components(separatedBy: ",")) }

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
        ["Review", "Continue", "Continue"]
      ),
      (
        "practice-reopened", CallFixtures.practiceCall, false,
        ["Review", "Continue"]
      ),
      (
        "repeated", CallFixtures.practiceCall, false,
        ["Review", "Use “con”", "La cuenta, por favor."]
      ),
      ("boss", CallFixtures.bossCall, false, ["Review", "Continue"]),
      (
        "boss-locked",
        CallFixtures.bossCall.replacingOccurrences(
          of: #""locked": false"#, with: #""locked": true"#),
        false, []
      ),
      ("speaking-mock", CallFixtures.speakingMock, false, ["Continue", "Continue"]),
      ("toefl", CallFixtures.toefl, false, ["Continue", "Continue"]),
      ("exam-task", CallFixtures.examTask, false, ["Continue"]),
      ("other-goal", CallFixtures.examTask, false, ["Continue"]),
    ]

    for (name, json, fresh, walk) in calls {
      let conversation = try JSONDecoder().decode(LanguageConversation.self, from: Data(json.utf8))
      for size in name == "practice-reopened"
        ? Size.allCases : [.phone, .phoneLarge, .phoneDark, .ipad]
      {
        try await capture(name, size: size, walk: walk, returns: fresh) {
          ConversationResultView(
            conversation: conversation,
            activeGoalID: name == "other-goal" ? Self.callID : CallFixtures.goalID,
            day: fresh
              ? DayResult(
                ceremony: nil, certificates: [], missionMoment: nil,
                reached: DayResult.Reached(energy: 60, level: nil)) : nil,
            replay: { _ in })
        }
      }
    }

    // The buddy's panel from each kind of call, before anything is asked and with a turn to
    // restore.
    let panels: [(String, TutorScope.CallTopic, [TutorSuggestion])] = [
      (
        "call", .call,
        TutorSuggestion.call(hasFeedback: true, betterWay: true, word: "cuenta")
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
        defaults: ownDefaults())
      await run.mock.load()
      let view = try XCTUnwrap(run.view)
      let report = MockResultView(run: run, view: view)
        .navigationBarTitleDisplayMode(.inline)
        .taskClose { Button(role: .close) {} }
      for size in Size.allCases {
        try await capture(
          settling ? "mock-settling" : "mock", size: size, walk: ["Continue", "Continue"],
          returns: false, dependencies: dependencies
        ) {
          report
        }
      }

      for size in [Size.phone, .phoneDark, .ipad] {
        try await capture(
          settling ? "mock-export-error" : "mock-export", size: size,
          walk: ["Details", "Export"], returns: false, dependencies: dependencies
        ) {
          report
        }
      }

      if !settling {
        for size in Size.allCases {
          let start = size.frame.width >= PaneSpace.minimumPagesWidth ? [] : ["Continue"]
          try await capture(
            "mock-review", size: size,
            walk: start + [
              "Not sure", "Wrong", "Toledo recibió", "¿Cuándo es la cita?", "Details",
            ],
            returns: false, dependencies: dependencies
          ) {
            report
          }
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

  func testCallPages() async throws {
    guard ProcessInfo.processInfo.environment["ZOONK_CALLS_CAPTURE"] != nil else {
      throw XCTSkip("On-demand review pictures")
    }
    let goal = CallFixtures.goalID
    for screen in [
      "hub", "hub-guest", "hub-limit", "paper", "paper-paused", "situation", "unit",
      "unwritten", "paused", "exam", "exam-unwritten", "guest", "limit",
    ] {
      let dependencies = AppDependencies.hosted(transport: CallPageTransport(screen: screen))
      let voice = dependencies.voice
      let isHub = screen.hasPrefix("hub") || screen.hasPrefix("paper")
      let router = AppRouter()
      if screen == "paper-paused" { router.speakingTask = "t1" }
      for size in [Size.phone, .phoneLarge, .ipad, .phoneDark, .wide] {
        try await capture(
          screen, size: size, walk: [], returns: false,
          dependencies: dependencies, navigation: isHub
        ) {
          if isHub {
            SpeakingHub(
              goalId: goal, calls: voice.unitCalls(goalId: goal),
              history: voice.callHistory(goalId: goal)
            )
            .environment(router)
          } else if screen == "exam" || screen == "exam-unwritten" {
            ConversationScreen(preview: .examSpeaking(goalId: goal, task: "dele-b1-2"))
          } else {
            ConversationScreen(
              preview: screen == "situation"
                ? .personal(goalId: goal, scenarioId: nil)
                : .practice(chapterId: Self.callID, goalId: goal))
          }
        }
      }
    }
  }

  func testCallInProgress() async throws {
    guard ProcessInfo.processInfo.environment["ZOONK_CALLS_CAPTURE"] != nil else {
      throw XCTSkip("On-demand review pictures")
    }
    var conversation = try JSONDecoder().decode(
      LanguageConversation.self, from: Data(CallFixtures.practiceCall.utf8))
    conversation.result = nil
    conversation.status = .ready
    conversation.minutes = 2
    conversation.hintMeanings = ["Could I have…?"]
    for size in [Size.phone, .phoneLarge, .phoneDark, .ipad, .wide] {
      try await capture("intro", size: size, walk: [], returns: false) {
        ConversationIntro(intro: CallIntro(conversation)) {
          Button {
          } label: {
            CallButtonTitle(callee: conversation.character.name)
          }
          .buttonStyle(.mainAction)
        }
        .taskTitle(ConversationTitle(conversation: conversation).text)
        .navigationBarTitleDisplayMode(.inline)
      }
      try await capture("dropped", size: size, walk: [], returns: false) {
        DroppedCallView(dropped: .init(reason: nil, retry: .callAgain), limit: nil, name: "Lucía") {
          _ in
        }
      }
      let transport = FakeTransport()
      let call = LiveCall(conversation: conversation, client: FakeServer().client(transport))
      await call.start()
      defer { call.leave() }
      for live in [false, true] {
        if live {
          transport.onEvent?(.started)
          transport.onEvent?(
            .transcript(
              speaker: .character, delta: "¡Hola! ¿Qué te pongo?", startMs: 0, endMs: 1000))
          transport.onEvent?(
            .transcript(
              speaker: .learner, delta: "Quiero un café con leche.", startMs: 1500, endMs: 2600))
        }
        try await capture(live ? "live" : "ringing", size: size, walk: [], returns: false) {
          ConversationLiveView(
            call: call, conversation: conversation, saving: nil, onEnd: {}, onRetrySave: {}
          )
          .taskTitle(Text(conversation.title))
          .navigationBarTitleDisplayMode(.inline)
        }
      }
    }
  }

  private func capture(
    _ name: String, size: Size, walk: [String], returns: Bool,
    dependencies: AppDependencies = .hosted(), navigation: Bool = true,
    @ViewBuilder _ screen: () -> some View
  ) async throws {
    if let pictures, !pictures.contains(where: { $0.hasPrefix("\(name)-\(size.rawValue)-") }) {
      return
    }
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
      .zoonkStyles().measuresWindow())
    defer {
      window.rootViewController?.dismiss(animated: false)
      window.isHidden = true
      window.rootViewController = nil
    }
    if size == .ipad || size == .wide { window.frame = size.frame }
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
      if name.hasPrefix("mock-export") {
        try await activate(label, in: window)
        if name == "mock-export", label == "Export" {
          try await waitForTestCondition("The share sheet did not open over Details") {
            let details = window.rootViewController?.presentedViewController
            return details?.presentedViewController?.isBeingPresented == false
          }
        }
      } else if try await !press(label, in: window) {
        break
      }
      step += 1
      try await settle(afterPresentation: name.hasPrefix("mock-"))
      try save("\(name)-\(size.rawValue)-\(step)")
    }

    if returns, try await press("Back", in: window) {
      try await settle()
      try save("\(name)-\(size.rawValue)-back")
    }
  }

  private func settle(afterPresentation: Bool = false) async throws {
    try await Task.sleep(for: .milliseconds(afterPresentation ? 1300 : 1000))
  }

  private func save(_ name: String) throws {
    if let pictures, !pictures.contains(name) { return }
    let path = try XCTUnwrap(ProcessInfo.processInfo.environment["ZOONK_CALLS_CAPTURE"])
    XCTAssertTrue(LayoutCapture.isOn, "Capture runner must pass -ZOONK_LAYOUT_CAPTURE 1")
    try writeRender(
      scenario: name, named: name, in: URL(fileURLWithPath: path, isDirectory: true))
  }

  /// Presses the enabled control VoiceOver reads as `label`, if the screen has one.
  private func press(_ label: String, in window: UIWindow) async throws -> Bool {
    let buttons = accessibilityElements(in: window).filter {
      $0.isAccessibilityElement && !$0.accessibilityTraits.contains(.notEnabled)
        && $0.accessibilityTraits.contains(.button)
    }
    let ready =
      buttons.last { $0.accessibilityLabel == label }
      ?? buttons.last { $0.accessibilityLabel?.hasPrefix(label) == true }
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
    if operationID == "exportMock" && !settling {
      return (
        HTTPResponse(
          status: .ok,
          headerFields: [
            .contentType: "text/markdown",
            .contentDisposition: "attachment; filename=\"zoonk-dele-b1-mock-2-2026-10-29.md\"",
          ]), HTTPBody("# Mock exam 2 · DELE B1\n")
      )
    }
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

  /// A picture question's own picture, drawn here so it loads without the network.
  private static let calendar: String = {
    let size = CGSize(width: 640, height: 400)
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    let png = UIGraphicsImageRenderer(size: size, format: format).pngData { context in
      UIColor(white: 0.97, alpha: 1).setFill()
      context.fill(CGRect(origin: .zero, size: size))
      for (index, day) in ["L 13", "M 14", "X 15", "J 16", "V 17"].enumerated() {
        day.draw(
          at: CGPoint(x: 40 + index * 118, y: 180),
          withAttributes: [.font: UIFont.boldSystemFont(ofSize: 36)])
      }
      UIColor.systemRed.setStroke()
      let ring = UIBezierPath(ovalIn: CGRect(x: 142, y: 140, width: 116, height: 120))
      ring.lineWidth = 6
      ring.stroke()
    }
    return "data:image/png;base64,\(png.base64EncodedString())"
  }()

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
      "planItemId": null, "purpose": "practice", "questions": 8,
      "reached": {"energy": null, "level": null},
      "result": {
        "areas": [
          {"colorKey": "languages", "correct": 3, "name": "Reading", "score": null,
           "secondsPerQuestion": 50, "targetSecondsPerQuestion": null, "total": 4},
          {"colorKey": "general", "correct": 1, "name": "Listening", "score": null,
           "secondsPerQuestion": 40, "targetSecondsPerQuestion": null, "total": 4}
        ],
        "blank": 1, "calibration": null, "coherence": null, "correct": 4,
        "irt": {"high":510,"low":440,"scale":{"max":1000,"min":0},"score":475,"se":0.35,"theta":-0.25},
        "minutesUsed": 28, "movedTopics": null, "net": null,
        "plannedMinutes": 30, "points": null, "scoring": "irt",
        "preparation": {"after": 0.62, "before": 0.48}, "previous": null,
        "topics": [], "total": 8, "unansweredAtTimeout": 0
      },
      "reusedQuestions": 0,
      "review": [
        {"area": "Listening", "citation": null, "context": "Nos vemos el martes que viene a las diez.",
         "correctAnswer": "El martes", "explanation": "The speaker says “el martes que viene”.",
         "format": "multipleChoice",
         "image": {"alt": "A calendar page with Tuesday the 14th circled", "height": 400,
          "url": "\(calendar)", "width": 640},
         "itemId": "item-1", "learnerAnswer": "El lunes", "number": 1,
         "options": ["El lunes", "El martes"], "outcome": "wrong", "question": "¿Cuándo es la cita?",
         "seconds": 32, "section": 0, "set": null, "topic": "Days of the week", "total": 8, "unsure": true},
        {"area": "Reading", "correctAnswer": "false", "format": "trueFalse", "itemId": "item-2",
         "learnerAnswer": "true", "number": 2, "options": null, "outcome": "wrong",
         "question": "Toledo recibió más visitas que Madrid.", "seconds": 25, "section": 0,
         "topic": "Travel", "total": 8, "unsure": false,
         "visual": {"kind": "chart", "chart": "bar", "axisStart": null, "title": "Visitas en mayo",
          "categoryLabel": "Ciudad", "valueLabel": "Visitas", "unit": null,
          "categories": ["Madrid", "Toledo", "León"],
          "series": [{"name": "Visitas", "values": [420, 260, 180]}], "source": null}},
        {"area": "Listening", "correctAnswer": "A las diez", "format": "typed", "itemId": "item-3",
         "learnerAnswer": null, "number": 3, "options": null, "outcome": "blank",
         "question": "¿A qué hora se reúnen?", "seconds": 20, "section": 0,
         "topic": "Telling time", "total": 8, "unsure": true},
        {"area": "Listening", "correctAnswer": "Dos", "format": "typed", "itemId": "item-4",
         "learnerAnswer": "2", "number": 4, "options": null, "outcome": "right",
         "question": "¿Cuántas personas hablan?", "seconds": 10, "section": 0,
         "topic": "Numbers", "total": 8, "unsure": true},
        {"area": "Reading", "correctAnswer": "Madrid, Toledo", "format": "multipleChoice",
         "itemId": "item-5", "learnerAnswer": "Madrid", "number": 5, "options": ["Madrid", "Toledo", "León"],
         "outcome": "partial", "question": "¿Qué ciudades visitaron?", "seconds": 11, "section": 0,
         "topic": "Travel", "total": 8, "unsure": true},
        {"area": "Reading", "correctAnswer": "El tren", "format": "typed", "itemId": "item-6",
         "learnerAnswer": "El tren", "number": 6, "options": null, "outcome": "right",
         "question": "¿Qué medio de transporte usaron?", "seconds": 13, "section": 0,
         "topic": "Travel", "total": 8, "unsure": false},
        {"area": "Reading", "correctAnswer": "El sábado", "format": "typed", "itemId": "item-7",
         "learnerAnswer": "El sábado", "number": 7, "options": null, "outcome": "right",
         "question": "¿Cuándo volvieron?", "seconds": 19, "section": 0,
         "topic": "Travel", "total": 8, "unsure": false},
        {"area": "Reading", "correctAnswer": "Dos", "format": "typed", "itemId": "item-8",
         "learnerAnswer": "Dos", "number": 8, "options": null, "outcome": "right",
         "question": "¿Cuántos días estuvieron allí?", "seconds": 10, "section": 0,
         "topic": "Travel", "total": 8, "unsure": false}
      ],
      "scoreNotes": {"counts": "rightAnswers", "noticeScoring": null, "relative": false, "scale": null},
      "scoring": "irt", "scoringNote": null,
      "sections": [
        {"breakAfterMinutes": null, "colorKey": "general", "essays": 0, "index": 0, "minutes": 30,
         "name": "Part 1", "navigation": null, "questions": 8, "status": "done", "tools": null}
      ],
      "sessionId": null, "settling": false, "shape": {"area": null, "day": 1, "kind": "full"},
      "sizeSource": {"formats": null, "material": false, "pastEdition": null, "questions": "notice",
                     "subjects": null, "time": "notice"},
      "speaking": null, "startTime": null, "status": "finished", "timeZone": "UTC",
      "trueFalseLabels": "rightWrong",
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
          "answer": "Try “¿Me pone un café con leche, por favor?” when ordering in Spain.",
          "context": {"kind": "call"}, "createdAt": "2026-12-05T10:00:00.000Z",
          "id": "66666666-6666-4666-8666-666666666666", "planChange": null,
          "question": "How else could I say it?", "status": "completed",
          "toolOffer": null, "updatedAt": "2026-12-05T10:00:05.000Z"
        }
      ]
    }
    """
}

private struct CallPageTransport: ClientTransport {
  let screen: String

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    let goal = CallFixtures.goalID
    let limit =
      switch screen {
      case "guest", "hub-guest": #"{"period":"total","tier":"guest"}"#
      case "limit", "hub-limit": #"{"period":"day","tier":"free"}"#
      default: "null"
      }
    let call = """
      {"character":{"name":"Lucía","role":"Barista"},"defaultMinutes":2,"limit":\(limit),
       "minutes":[1,2],"plusMinutes":[3,5],"paused":\(screen == "paused" || screen == "paper-paused")}
      """
    let json: String
    switch operationID {
    case "getSpeakingPaper":
      let exam = try XCTUnwrap(
        JSONSerialization.jsonObject(with: Data(DeleExamTransport.json.utf8)) as? [String: Any])
      var paper = try XCTUnwrap(exam["speaking"] as? [String: Any])
      if screen == "paper-paused" { paper["access"] = "callsPaused" }
      json = String(decoding: try JSONSerialization.data(withJSONObject: paper), as: UTF8.self)
    case "listUnitCalls":
      json = """
        {"call":\(call),"goalId":"\(goal)","hasPaper":\(screen.hasPrefix("paper")),"mock":null,"personal":null,
         "current":{"chapterId":"\(goal)","title":"Coffee in Madrid","situation":"Ordering at a café",
         "character":"Lucía","role":"Barista"},
         "earlier":[{"chapterId":"66666666-6666-4666-8666-666666666666","title":"Greetings",
         "situation":null,"character":null,"role":null}]}
        """
    case "listCalls" where screen == "hub-guest":
      json = #"{"items":[],"nextCursor":null}"#
    case "listCalls":
      json = """
        {"items":[{"atLevel":null,"bandHigh":null,"bandLow":null,"character":"Lucía",
          "conversationId":"\(goal)","endedAt":"2026-12-05T10:00:00.000Z",
          "level":"A2","rated":null,"title":"Coffee in Madrid"}],"nextCursor":null}
        """
    case "getCallPage" where screen == "exam-unwritten":
      json = """
        {"activity":"describePhoto","call":\(call),"conversationId":null,"intro":null,
         "plusRequired":false,"previewId":null,"title":"DELE B1","topics":["Describir una fotografía"]}
        """
    case "getCallPage":
      let intro =
        switch screen {
        case "unwritten", "situation", "exam": "null"
        default: CallFixtures.practiceCall
        }
      let id = screen == "exam" ? #""44444444-1111-4111-8111-111111111111""# : "null"
      json = """
        {"call":\(call),"conversationId":\(id),"intro":\(intro),"plusRequired":false,"previewId":null,
         "title":"Coffee in Madrid","topics":["Ordering a drink","Asking for the bill"]}
        """
    case "getLanguageConversation":
      var ready = try XCTUnwrap(
        JSONSerialization.jsonObject(with: Data(CallFixtures.examTask.utf8)) as? [String: Any])
      ready["status"] = "ready"
      ready["result"] = NSNull()
      json = String(decoding: try JSONSerialization.data(withJSONObject: ready), as: UTF8.self)
        .replacingOccurrences(
          of: #""instructions":[]"#,
          with: #""instructions":["Describe el mercado. ¿Qué vende la gente?"]"#)
    default: throw APIError.network
    }
    return (
      HTTPResponse(status: .ok, headerFields: [.contentType: "application/json"]), HTTPBody(json)
    )
  }
}
