import Foundation
import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import Testing

@testable import Zoonk

/// Opens every screen in the whole app, on answers made from the contract, so one that closes the
/// app or can't show what it loaded fails here, on whichever system the tests run. A test process
/// gets an iPhone's stack (`limitStackToPhone`).
@Suite(.serialized)
@MainActor
struct EveryScreenTests {
  @Test(arguments: Screen.all)
  func opens(_ screen: Screen) async throws {
    let server = SampleServer()
    let dependencies = AppDependencies.hosted(
      transport: server, learnerSummaryAPI: OneGoalSummary(kind: screen.goal))
    await dependencies.learnerSummaryStore.summary.load()
    let router = AppRouter()
    // Learn is under everything else otherwise, and each screen would count its work too.
    router.selectedTab = .search
    var failures: [ShownFailureReport] = []
    let scene = try #require(UIApplication.shared.connectedScenes.first as? UIWindowScene)
    let window = UIWindow(windowScene: scene)
    window.rootViewController = UIHostingController(
      rootView: AppTabView()
        .appDependencies(dependencies)
        .environment(router)
        .environment(\.shownFailures, ShownFailures(send: { failures.append($0) }))
        .zoonkStyles())
    window.makeKeyAndVisible()
    defer {
      window.rootViewController?.dismiss(animated: false)
      window.isHidden = true
      window.rootViewController = nil
      window.windowScene = nil
    }

    screen.open(router)
    try await server.waitUntilQuiet()

    if let folder = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] {
      let picture = UIGraphicsImageRenderer(bounds: window.bounds).pngData { _ in
        window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
      }
      try picture.write(to: URL(filePath: folder).appending(path: "\(screen).png"))
    }

    #expect(failures.map(\.message) == [], "\(screen) opened on a failure")
  }

  /// A new screen joins the list, or nothing here would open it.
  @Test func everyRouteAndSheetIsListed() throws {
    let app = testSourceURL().deletingLastPathComponent().appending(path: "../Zoonk/Navigation")

    func cases(of type: String, in file: String) throws -> Set<String> {
      let source = try String(contentsOf: app.appending(path: file), encoding: .utf8)
      let body = try #require(source.split(separator: "enum \(type):").last)
      return Set(
        body.prefix(while: { $0 != "}" }).split(separator: "\n").compactMap {
          $0.wholeMatch(of: #/  case (\w+).*/#).map { String($0.1) }
        })
    }

    let routes = try cases(of: "AppRoute", in: "AppRoute.swift")
    let sheets = try cases(of: "AppSheet", in: "AppRouter.swift")
    #expect(routes.count > 50 && sheets.count > 10)
    let listed = Set(Screen.all.map(\.name))
    #expect(routes.union(sheets).subtracting(listed).sorted() == [])
  }
}

struct Screen: CustomTestStringConvertible, CustomStringConvertible, Sendable {
  let name: String
  let detail: String
  let goal: LearnerGoal.Kind
  let open: @MainActor @Sendable (AppRouter) -> Void

  var description: String {
    [name, detail, goal == .learn ? "" : goal.rawValue].filter { !$0.isEmpty }
      .joined(separator: " ")
  }
  var testDescription: String { description }

  private static func tab(_ tab: AppTab, _ goal: LearnerGoal.Kind) -> Screen {
    Screen(name: "\(tab)", detail: "tab", goal: goal) { $0.select(tab) }
  }

  private static func route(
    _ route: AppRoute, _ detail: String = "", _ goal: LearnerGoal.Kind = .learn
  ) -> Screen {
    Screen(name: caseName(route), detail: detail, goal: goal) { $0.open(route) }
  }

  private static func sheet(_ sheet: AppSheet, _ detail: String = "") -> Screen {
    Screen(name: caseName(sheet), detail: detail, goal: .learn) { $0.sheet = sheet }
  }

  private static func caseName(_ value: Any) -> String {
    Mirror(reflecting: value).children.first?.label ?? "\(value)"
  }

  private static let goalID = PageServer.goalID

  static let all: [Screen] =
    [LearnerGoal.Kind.learn, .exam, .language].flatMap { goal in
      [tab(.learn, goal), tab(.practice, goal), route(.stages(), "", goal)]
    }
    + [
      tab(.buddy, .learn), tab(.search, .learn),
      route(.stages(chapters: true), "chapters"),
      route(.subject(subjectKey: "a.subjects.0.key")),
      route(.chapter(chapterId: "c")),
      route(.languageUnit(chapterId: "c"), "", .language),
      route(.mindMaps()),
      route(.exam(), "", .exam),
      route(.mockChooser, "", .exam),
      route(.mistakes),
      route(.lessons()),
      route(.speaking, "", .language),
      route(.statistics()),
      route(.statistics(section: .level), "level"),
      route(.statistics(section: .energy), "energy"),
      route(.statistics(section: .activity), "activity"),
      route(.statistics(section: .score), "score"),
      route(.statistics(section: .patterns), "patterns"),
      route(.skillTest(.sitting("s"))),
      route(.ownPage()),
      route(.ownProject("p")),
      route(.person("p")),
      route(.personProject(.init(name: "p", id: "i"))),
      route(.personSkill(.init(name: "p", id: "i"))),
      route(.ownDomain),
      route(.brands),
      route(.brand(slug: "b")),
      route(.product(slug: "p", brandSlug: "b")),
      route(.brandCourse(slug: "c", brandSlug: "b")),
      route(.job(slug: "j", brandSlug: "b")),
      route(.catalog),
      route(.course(courseId: "c", title: "Course")),
      route(.search),
      route(.session),
      route(.collection),
      route(.questionBlock(sessionId: "s", blockId: "b")),
      route(.mistakePractice()),
      route(.testOut(.sitting(id: "t"))),
      route(.focusTest(goalId: goalID), "", .exam),
      route(.placementTest(goalId: goalID)),
      route(.levelTest(goalId: goalID), "", .language),
      route(.challenge(planItemId: "p")),
      route(.checkpoint(blockId: "b"), "", .language),
      route(.essay(blockId: "b"), "", .exam),
      route(.writingAnswer(attemptId: "a"), "", .exam),
      route(.mock(blockId: "b"), "", .exam),
      route(.mindMap(goalId: goalID, chapterId: "c")),
      route(.mindMapStudy(goalId: goalID, tab: .saved)),
      route(.ownMindMap(id: "m")),
      route(.publicMindMap(slug: "m")),
      route(.sharedMindMap(code: "m")),
      route(.pronunciation(), "", .language),
      route(.conversation(conversationId: "c"), "", .language),
      route(.call(.practice(chapterId: "c", goalId: goalID)), "", .language),
      route(.startGoal()),
      route(.goalSetup(goalId: goalID)),
      route(.ask(.request(id: "r"))),
      route(.courseStart(courseId: "c")),
      route(.explain(goalId: goalID)),
      route(.planLink(planId: "p")),
      route(.missionDone([MissionMoment(mission: .firstSteps, next: nil, nextSteps: 0, steps: 2)])),
      sheet(.account()),
      sheet(.account(.aboutYou), "about you"),
      sheet(.account(.certificates), "certificates"),
      sheet(.account(.preferences), "preferences"),
      sheet(.account(.profile), "profile"),
      sheet(.account(.reminders), "reminders"),
      sheet(.chooseFocus(goalId: goalID)),
      sheet(.feedback(screen: "s")),
      sheet(.examDateNote(label: "l", text: "t")),
      sheet(.keyboardShortcuts),
      sheet(
        .makeRoom(
          LearnerWaitingGoal(id: "g", input: .init(goals: []), locked: false, displayName: "Goal"))),
      sheet(.makeRoomForPlan("p")),
      sheet(.mindMapMaker),
      sheet(.readyLessons(.entry)),
      sheet(.search),
      sheet(.signIn),
      sheet(.signInAfterLesson),
      sheet(.subscription),
      sheet(.tutor(.chapter(chapterId: "c"), quote: nil)),
    ]
    + SampleLesson.byFirstScreen.keys.sorted().map { route(.lesson(lessonId: $0), $0) }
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

  private var lastRequest = ContinuousClock.now

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    lastRequest = .now

    switch operationID {
    case "getLibraryLesson":
      let id = request.path?.split(separator: "/").last?.removingPercentEncoding ?? ""
      return jsonResponse(try #require(SampleLesson.byFirstScreen[id]))
    case "createLibraryLessonStart":
      return jsonResponse(SampleLesson.start, status: .created)
    default:
      // A stream, such as a generation's progress, has no sample.
      guard let answer = try Self.answers.get()[operationID] else { throw APIError.network }
      return jsonResponse(answer.json, status: .init(code: answer.status))
    }
  }

  /// A screen asks for more as its first answers arrive.
  func waitUntilQuiet() async throws {
    lastRequest = .now
    let deadline = ContinuousClock.now + .seconds(5)
    while lastRequest.duration(to: .now) < .milliseconds(500), .now < deadline {
      try await Task.sleep(for: .milliseconds(50))
    }
  }
}

/// Lessons main's and core's tests play, one for each kind of screen, opening on it. A sample made
/// from the contract alone has numbers that point at nothing.
private enum SampleLesson {
  static let start =
    #"{"answers":[],"hyperdrive":{"knownStepIds":[],"streak":0},"optionalStepIds":[],"place":null,"replay":false,"saved":false,"sessionId":null,"runId":"run","startedAt":"2026-12-27T09:00:00.000Z"}"#

  static let byFirstScreen: [String: Data] = {
    do {
      return try read()
    } catch {
      preconditionFailure("The sample lessons didn't read: \(error)")
    }
  }()

  private static func read() throws -> [String: Data] {
    let packages = testSourceURL().deletingLastPathComponent().appending(path: "../../../packages")
    func json(_ path: String) throws -> Any {
      try JSONSerialization.jsonObject(with: Data(contentsOf: packages.appending(path: path)))
    }

    var lesson =
      try json("core/fixtures/drawn-lessons/marchas-da-bicicleta.json") as? [String: Any] ?? [:]
    lesson["scriptChoices"] = [Any]()
    let scenarios =
      try json("player/src/lesson/lesson-scenarios-native-fixtures.json") as? [[String: Any]] ?? []
    var steps: [String: [String: Any]] = [:]

    for step in scenarios.flatMap({ $0["steps"] as? [[String: Any]] ?? [] }) {
      steps[step["kind"] as? String ?? ""] = step
    }
    for step in lesson["steps"] as? [[String: Any]] ?? [] {
      steps["drawn-\(step["kind"] as? String ?? "")"] = step
    }

    return try steps.mapValues { step in
      lesson["steps"] = [step]
      return try JSONSerialization.data(withJSONObject: [
        "status": "ready", "lesson": lesson, "guestRuns": [Any](), "resume": [Any](),
        "saved": false, "tutorSuggestions": [Any](),
      ])
    }
  }
}
