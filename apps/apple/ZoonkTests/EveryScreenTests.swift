import Foundation
import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

/// Opens every screen in the whole app, on answers made from the contract, so one that closes the
/// app or can't show what it loaded fails here, on whichever system the tests run. The process has an
/// iPhone's stack (`limitStackToPhone`). On an iPhone it also reads each screen, since one that
/// opens on "This page isn't here" never drew the page.
@MainActor
final class EveryScreenTests: XCTestCase {
  override func setUp() async throws { executionTimeAllowance = 900 }

  func testEveryTabOpens() async throws { try await open(Screen.tabs) }
  func testEveryRouteOpens() async throws { try await open(Screen.routes) }
  func testEverySheetOpens() async throws { try await open(Screen.sheets) }

  /// A tap animates its answer, and SwiftUI draws part of what animates off the main thread.
  func testEveryLessonScreenOpensAndTakesATap() async throws {
    for (name, lesson) in SampleLesson.byFirstScreen.sorted(by: { $0.key < $1.key }) {
      let screen = Screen(route: .lesson(lessonId: name), name, says: SampleLesson.title)
      try? await open(screen) { window in
        guard let tap = lesson.tap, !ProcessInfo.processInfo.isMacCatalystApp else { return }
        try await self.activate(tap.answer, in: window)
        try await Task.sleep(for: tap.fade)
        try await self.activate(tap.button, in: window)
      }
    }
  }

  /// A new screen joins the list, or nothing here would open it.
  func testEveryRouteAndSheetIsListed() throws {
    let folder = testSourceURL().deletingLastPathComponent().appending(path: "../Zoonk/Navigation")

    func cases(of type: String, in file: String) throws -> Set<String> {
      let source = try String(contentsOf: folder.appending(path: file), encoding: .utf8)
      let body = try XCTUnwrap(source.split(separator: "enum \(type):").last)
      return Set(
        body.prefix(while: { $0 != "}" }).split(separator: "\n").compactMap {
          $0.wholeMatch(of: #/  case (\w+).*/#).map { String($0.1) }
        })
    }

    let routes = try cases(of: "AppRoute", in: "AppRoute.swift")
    let sheets = try cases(of: "AppSheet", in: "AppRouter.swift")
    XCTAssert(routes.count > 50 && sheets.count > 10, "The enums weren't read")
    XCTAssertEqual(
      routes.subtracting(Screen.routes.map(\.name)).subtracting(["lesson"]).sorted(), [])
    XCTAssertEqual(sheets.subtracting(Screen.sheets.map(\.name)).sorted(), [])
  }

  private func open(_ screens: [Screen]) async throws {
    // One that fails has said so, and the rest still open.
    for screen in screens { try? await open(screen) }
  }

  private func open(
    _ screen: Screen, then use: (UIWindow) async throws -> Void = { _ in }
  ) async throws {
    // Names the screen in the results when the app closes on it.
    XCTContext.runActivity(named: "Open \(screen)") { _ in }
    let isOnPhone = !ProcessInfo.processInfo.isMacCatalystApp
    if isOnPhone { try await readsWhatVoiceOverReads() }

    let server = SampleServer(goal: screen.goal)
    let dependencies = AppDependencies.hosted(
      transport: server, account: screen.isSignedIn ? .planTestAccount : nil,
      learnerSummaryAPI: OneGoalSummary(kind: screen.goal))
    await dependencies.learnerSummaryStore.summary.load()
    let router = AppRouter()
    // Learn is under everything else otherwise, and each screen would count its work too.
    router.selectedTab = screen.isSignedIn ? .search : .learn
    var failures: [String] = []
    let window = try show(
      AppTabView()
        .appDependencies(dependencies)
        .environment(router)
        .environment(\.lessonPlayerRoutes, .routed(by: router))
        .environment(\.practiceHooks, .routed(by: router, voice: dependencies.voice))
        .environment(
          \.tutorPlaces, .routed(by: router, onboarding: dependencies.onboardingStore)
        )
        .environment(\.shownFailures, ShownFailures(send: { failures.append($0.message) }))
        .zoonkStyles())
    defer { takeDown(window) }

    screen.open(router)
    if isOnPhone {
      try await waitForTestCondition("\(screen) opened without its content: \(spoken(in: window))")
      {
        self.spoken(in: window).contains(where: screen.isThere)
      }
    }
    let settled = try await server.waitUntilQuiet()
    XCTAssert(settled, "\(screen) never stopped asking the API")
    try await use(window)

    if let folder = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] {
      let picture = UIGraphicsImageRenderer(bounds: window.bounds).pngData { _ in
        window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
      }
      try picture.write(to: URL(filePath: folder).appending(path: "\(screen).png"))
    }

    XCTAssertEqual(failures, [], "\(screen) opened on a failure")
  }
}

private struct Screen: CustomStringConvertible {
  let name: String
  let detail: String
  let goal: LearnerGoal.Kind
  /// What the screen says once it's there, when no text of an answer is on it.
  let says: String?
  let isSignedIn: Bool
  let open: @MainActor (AppRouter) -> Void

  /// Every text of a sample answer is the place it has there, such as "a.goal.title".
  func isThere(_ text: String) -> Bool {
    says.map(text.contains) ?? text.contains(#/\b[aA]\.[a-z]/#)
  }

  var description: String {
    [name, detail, goal == .learn ? "" : goal.rawValue].filter { !$0.isEmpty }
      .joined(separator: " ")
  }

  init(
    tab: AppTab, _ goal: LearnerGoal.Kind = .learn, says: String? = nil,
    isSignedIn: Bool = true
  ) {
    name = "\(tab)"
    detail = isSignedIn ? "tab" : "tab signed out"
    self.goal = goal
    self.says = says
    self.isSignedIn = isSignedIn
    open = { $0.select(tab) }
  }

  init(
    route: AppRoute, _ detail: String = "", _ goal: LearnerGoal.Kind = .learn,
    says: String? = nil
  ) {
    name = Self.caseName(route)
    self.detail = detail
    self.goal = goal
    self.says = says
    isSignedIn = true
    open = { $0.open(route) }
  }

  init(
    sheet: AppSheet, _ detail: String = "", says: String? = nil, isSignedIn: Bool = true
  ) {
    name = Self.caseName(sheet)
    self.detail = detail
    goal = .learn
    self.says = says
    self.isSignedIn = isSignedIn
    open = { $0.sheet = sheet }
  }

  private static func caseName(_ value: Any) -> String {
    Mirror(reflecting: value).children.first?.label ?? "\(value)"
  }

  private static let goalID = PageServer.goalID

  static let tabs =
    [LearnerGoal.Kind.learn, .exam, .language].flatMap { goal in
      [Screen(tab: .learn, goal), Screen(tab: .practice, goal, says: "Mistakes notebook, 1")]
    }
    + [
      Screen(tab: .buddy), Screen(tab: .search, says: "Send feedback"),
      Screen(tab: .learn, says: "Log in", isSignedIn: false),
    ]

  static let routes = [
    Screen(route: .stages()),
    Screen(route: .stages(), "", .exam),
    Screen(route: .stages(), "", .language),
    Screen(route: .stages(chapters: true), "chapters"),
    Screen(route: .subject(subjectKey: "a.subjects.0.key")),
    Screen(route: .chapter(chapterId: "c")),
    Screen(route: .languageUnit(chapterId: "c"), "", .language),
    Screen(route: .mindMaps()),
    Screen(route: .exam(), "", .exam),
    Screen(route: .mockChooser, "", .exam),
    Screen(route: .mistakes),
    Screen(route: .lessons()),
    Screen(route: .speaking, "", .language),
    Screen(route: .statistics(), says: "Days studied"),
    Screen(route: .statistics(section: .level), "level", says: "White belt"),
    Screen(route: .statistics(section: .energy), "energy", says: "1% today"),
    Screen(route: .statistics(section: .activity), "activity", says: "1 day studied"),
    Screen(route: .statistics(section: .score), "score", says: "1 of 1 right"),
    Screen(route: .statistics(section: .patterns), "patterns", says: "Best day"),
    Screen(route: .skillTest(.sitting("s"))),
    Screen(route: .ownPage()),
    Screen(route: .ownProject(SampleServer.ownProjectID)),
    Screen(route: .person("p")),
    Screen(route: .personProject(.init(name: "p", id: "i"))),
    Screen(route: .personSkill(.init(name: "p", id: "i"))),
    Screen(route: .ownDomain),
    Screen(route: .brands),
    Screen(route: .brand(slug: "b")),
    Screen(route: .product(slug: "p", brandSlug: "b")),
    Screen(route: .brandCourse(slug: "c", brandSlug: "b")),
    Screen(route: .job(slug: "j", brandSlug: "b")),
    Screen(route: .catalog),
    Screen(route: .course(courseId: "c", title: "Course")),
    Screen(route: .search, says: "Explore courses"),
    Screen(route: .session),
    Screen(route: .collection),
    Screen(route: .questionBlock(sessionId: "s", blockId: "b"), says: "The Trickster"),
    Screen(route: .mistakePractice()),
    Screen(route: .testOut(.sitting(id: "t")), says: "1 of 1 right"),
    Screen(route: .focusTest(goalId: goalID), "", .exam, says: "Getting your test ready"),
    Screen(route: .placementTest(goalId: goalID), says: "Getting your test ready"),
    Screen(route: .levelTest(goalId: goalID), "", .language, says: "Preparing your level test"),
    Screen(route: .challenge(planItemId: "p")),
    Screen(route: .checkpoint(blockId: "b"), "", .language),
    Screen(route: .essay(blockId: "b"), "", .exam),
    Screen(route: .writingAnswer(attemptId: "a"), "", .exam),
    Screen(route: .mock(blockId: "b"), "", .exam),
    Screen(route: .mindMap(goalId: goalID, chapterId: "c")),
    // The sample's chapter and its lessons have ids of their own, so the reader has no map to draw.
    Screen(route: .mindMapStudy(goalId: goalID, tab: .lessons), says: "Done"),
    Screen(route: .ownMindMap(id: "m")),
    Screen(route: .publicMindMap(slug: "m")),
    Screen(route: .sharedMindMap(code: "m")),
    Screen(route: .pronunciation(), "", .language),
    Screen(route: .conversation(conversationId: "c"), "", .language),
    Screen(route: .call(.practice(chapterId: "c", goalId: goalID)), "", .language),
    Screen(route: .startGoal(), says: "That’s all the goals"),
    Screen(route: .goalSetup(goalId: goalID)),
    Screen(route: .ask(.request(id: "r"))),
    Screen(route: .courseStart(courseId: "c")),
    Screen(route: .explain(goalId: goalID)),
    Screen(route: .planLink(planId: "p")),
    Screen(
      route: .missionDone([MissionMoment(mission: .firstSteps, next: nil, nextSteps: 0, steps: 2)]),
      says: "Mission done"),
  ]

  static let sheets = [
    Screen(sheet: .account(), says: "Log out"),
    Screen(sheet: .account(.aboutYou), "about you"),
    Screen(sheet: .account(.certificates), "certificates"),
    Screen(sheet: .account(.preferences), "preferences"),
    Screen(sheet: .account(.profile), "profile", says: "Username"),
    Screen(sheet: .account(.reminders), "reminders"),
    Screen(sheet: .chooseFocus(goalId: goalID), says: "Where to focus"),
    Screen(sheet: .feedback(screen: "s"), says: "Send message"),
    Screen(sheet: .examDateNote(label: "Expected", text: "From last year"), says: "From last year"),
    Screen(sheet: .keyboardShortcuts, says: "Show this list"),
    Screen(
      sheet: .makeRoom(
        LearnerWaitingGoal(id: "g", input: .init(goals: []), locked: false, displayName: "Goal")),
      says: "Make room for Goal"),
    Screen(sheet: .makeRoomForPlan("Plan"), says: "Make room for Plan"),
    Screen(sheet: .mindMapMaker, says: "Make my map"),
    Screen(sheet: .readyLessons(.entry)),
    Screen(sheet: .search, says: "Send feedback"),
    Screen(sheet: .signIn, says: "Log in", isSignedIn: false),
    Screen(sheet: .signInAfterLesson, says: "Log in", isSignedIn: false),
    Screen(sheet: .subscription, says: "Every goal"),
    Screen(sheet: .tutor(.chapter(chapterId: "c"), quote: nil)),
  ]
}

/// Answers each operation with a sample of what the contract says it sends.
private actor SampleServer: ClientTransport {
  private static let answers: Result<[String: (json: Data, status: Int)], any Error> = Result {
    let contract = try Contract()
    return try contract.operations.reduce(into: [:]) { answers, operation in
      guard let answer = contract.answers(of: operation).first else { return }
      let json = try JSONSerialization.data(
        withJSONObject: contract.answer(answer.schema), options: .fragmentsAllowed)
      answers[operation] = (json, answer.status)
    }
  }

  static let ownProjectID: String = {
    let page = try? fields(of: answers.get()["getOwnPage"]?.json)
    return (page?["projects"] as? [[String: Any]])?.first?["id"] as? String ?? ""
  }()

  private static func fields(of json: Data?) throws -> [String: Any] {
    try JSONSerialization.jsonObject(with: XCTUnwrap(json)) as? [String: Any] ?? [:]
  }

  private let goal: LearnerGoal.Kind
  private var lastRequest = ContinuousClock.now

  init(goal: LearnerGoal.Kind) { self.goal = goal }

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    lastRequest = .now

    if operationID == "getLibraryLesson" {
      let id = request.path?.split(separator: "/").last?.removingPercentEncoding ?? ""
      return offline(try XCTUnwrap(SampleLesson.byFirstScreen[id]).json)
    }
    if operationID == "createLibraryLessonStart" {
      return jsonResponse(SampleLesson.start, status: .created)
    }

    // A stream, such as a generation's progress, has no sample.
    guard let answer = try Self.answers.get()[operationID] else { throw APIError.network }
    var json = answer.json
    if operationID == "getLearn" {
      var learn = try Self.fields(of: json)
      let shown = learn["goal"] as? [String: Any] ?? [:]
      learn["goal"] = shown.merging(["kind": goal.rawValue]) { $1 }
      json = try JSONSerialization.data(withJSONObject: learn)
    }
    return offline(json, status: .init(code: answer.status))
  }

  /// `AsyncImage` loads past the app's own loader, so no address leads anywhere.
  private func offline(
    _ json: Data, status: HTTPResponse.Status = .ok
  ) -> (HTTPResponse, HTTPBody?) {
    jsonResponse(
      String(decoding: json, as: UTF8.self)
        .replacing(#/https:\\?/\\?/[^\\/"]+/#, with: "https://zoonk.test"), status: status)
  }

  /// A screen asks for more as its first answers arrive.
  func waitUntilQuiet() async throws -> Bool {
    lastRequest = .now
    let deadline = ContinuousClock.now + .seconds(10)
    while lastRequest.duration(to: .now) < .milliseconds(500) {
      guard ContinuousClock.now < deadline else { return false }
      try await Task.sleep(for: .milliseconds(50))
    }
    return true
  }
}

/// Lessons main's, core's and the app's own tests play, one for each kind of screen, opening on it.
/// A sample made from the contract alone has numbers that point at nothing.
private enum SampleLesson {
  static let title = "Por que a bicicleta tem marchas"
  static let start =
    #"{"answers":[],"hyperdrive":{"knownStepIds":[],"streak":0},"optionalStepIds":[],"place":null,"replay":false,"saved":false,"sessionId":null,"runId":"run","startedAt":"2026-12-27T09:00:00.000Z"}"#

  /// An answer to tap, then what sends it.
  struct Tap {
    let answer: String
    var button = "Check"
    /// Its mark fades in as its word starts to play, and only then has the tap's drawing ended.
    let fade = Duration.seconds(1)
  }

  static let byFirstScreen: [String: (json: Data, tap: Tap?)] = {
    do {
      return try read()
    } catch {
      preconditionFailure("The sample lessons didn't read: \(error)")
    }
  }()

  private static func read() throws -> [String: (json: Data, tap: Tap?)] {
    let tests = testSourceURL().deletingLastPathComponent()
    func json(_ path: String) throws -> Any {
      try JSONSerialization.jsonObject(with: Data(contentsOf: tests.appending(path: path)))
    }

    var lesson =
      try json("../../../packages/core/fixtures/drawn-lessons/marchas-da-bicicleta.json")
      as? [String: Any] ?? [:]
    let scenarios =
      try json("../../../packages/player/src/lesson/lesson-scenarios-native-fixtures.json")
      as? [[String: Any]] ?? []
    let conversations = try json("Fixtures/reply-conversations.json") as? [String: [String: Any]]
    let drawn = lesson["steps"] as? [[String: Any]] ?? []
    let steps =
      scenarios.flatMap { $0["steps"] as? [[String: Any]] ?? [] }
      + (conversations?["italian"]?["steps"] as? [[String: Any]] ?? [])
    var samples = Dictionary(steps.map { ($0["kind"] as? String ?? "", $0) }) { $1 }
    if let reply = samples["reply"] { samples["translation"] = try translation(from: reply) }
    samples.merge(drawn.map { ("drawn-\($0["kind"] as? String ?? "")", $0) }) { $1 }
    lesson["scriptChoices"] = [Any]()

    return try samples.mapValues { step in
      lesson["steps"] = [step]
      let ready: [String: Any] = [
        "status": "ready", "lesson": lesson, "guestRuns": [Any](), "resume": [Any](),
        "saved": false, "tutorSuggestions": [Any](),
      ]
      return (try JSONSerialization.data(withJSONObject: ready), tap(in: step))
    }
  }

  private static func tap(in step: [String: Any]) -> Tap? {
    let options = (step["content"] as? [String: Any])?["options"] as? [[String: Any]]
    let exercise = step["exercise"] as? [String: Any]
    func first(_ list: String) -> String? {
      (exercise?[list] as? [[String: Any]])?.first?["word"] as? String
    }
    return switch step["kind"] as? String {
    case "check": (options?.first?["text"] as? String).map { Tap(answer: $0) }
    case "translation": first("translationOptions").map { Tap(answer: $0) }
    case "reply": first("wordBankOptions").map { Tap(answer: $0, button: "Send") }
    default: nil
    }
  }

  /// "Translate this word", whose options play as they're tapped. No fixture has one.
  private static func translation(from reply: [String: Any]) throws -> [String: Any] {
    var step = reply
    var exercise = reply["exercise"] as? [String: Any] ?? [:]
    let audio = try silence().absoluteString
    let words = ["gate", "door", "key", "road"]
    exercise["kind"] = "translation"
    exercise["sentence"] = nil
    exercise["word"] = [
      "id": "gate", "word": "gate", "translation": "portão", "audioUrl": audio,
      "distractors": [Any](),
    ]
    exercise["translationOptions"] = words.map { ["id": $0, "word": $0, "audioUrl": audio] }
    step["exercise"] = exercise
    step["kind"] = "translation"
    return step
  }

  /// Half a second of a WAV file.
  private static func silence() throws -> URL {
    let samples = Data(count: 8_000)
    func bytes(_ value: Int, _ count: Int) -> Data {
      Data((0..<count).map { UInt8(truncatingIfNeeded: value >> (8 * $0)) })
    }
    var wav = Data("RIFF".utf8) + bytes(36 + samples.count, 4) + Data("WAVEfmt ".utf8)
    wav += bytes(16, 4) + bytes(1, 2) + bytes(1, 2) + bytes(8_000, 4) + bytes(16_000, 4)
    wav += bytes(2, 2) + bytes(16, 2) + Data("data".utf8) + bytes(samples.count, 4) + samples
    let file = URL.temporaryDirectory.appending(path: "silence.wav")
    try wav.write(to: file)
    return file
  }
}
