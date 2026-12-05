import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

/// Review pictures of a narrow goal's lessons saying what each settles in the learner's question:
/// Today's next row, Up next, the chapter's lessons and the lesson tutor's suggestions, written only
/// on demand: `TEST_RUNNER_ZOONK_SHOTS=<folder> make -C apps/apple test
/// ONLY_TESTING=ZoonkTests/GoalConnectionShots`. With `TEST_RUNNER_ZOONK_LAYOUT_CAPTURE=1`, the
/// light phone pictures are also measured into the folder's `measured/`, as `pr:media adopt` takes
/// a render.
@MainActor
final class GoalConnectionShots: XCTestCase {
  private enum Screen: String, CaseIterable {
    case today
    case upNext = "up-next"
    case chapter
    case tutor
  }

  func testWritesPictures() async throws {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write them")
    }

    let folder = URL(fileURLWithPath: path)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)

    for screen in Screen.allCases {
      for (variant, scheme, size) in [
        ("light", ColorScheme.light, DynamicTypeSize.large),
        ("dark", .dark, .large),
        ("large-text", .light, .accessibility2),
      ] {
        try await write(screen, scheme: scheme, size: size, variant: variant, in: folder)
      }
    }
  }

  private func write(
    _ screen: Screen, scheme: ColorScheme, size: DynamicTypeSize, variant: String,
    in folder: URL
  ) async throws {
    let clients = APIClientFactory(
      baseURL: URL(string: "https://api.zoonk.test")!, transport: GoalConnectionServer())
    let dependencies = AppDependencies(
      clients: clients, session: .preview(account: .planTestAccount), imageLoader: .live(),
      subscriptionStore: .live(), learnerSummaryAPI: OneGoalSummary(kind: .learn))
    await dependencies.learnerSummaryStore.summary.load()
    let view = try GoalConnectionDay.today()
    let study = StudyAPIStub(today: .day(view), session: view.session)
    let today = TodayStore(api: study, cache: dependencies.cache)
    await today.today.load()
    let sessions = StudySessionStore(api: study, cache: dependencies.cache, today: today)

    let window = try show(
      try await page(screen, clients: clients, cache: dependencies.cache)
        .environment(today)
        .environment(sessions)
        .environment(AppRouter())
        .appDependencies(dependencies)
        .zoonkStyles()
        .dynamicTypeSize(size)
        .preferredColorScheme(scheme))
    window.overrideUserInterfaceStyle = scheme == .dark ? .dark : .light
    try await waitForLayout(in: window)

    let name = "\(screen.rawValue).\(variant)"
    try await settledPicture(window).write(to: folder.appending(path: "\(name).png"))

    if variant == "light" {
      try measure(screen.rawValue, in: folder)
    }

    window.isHidden = true
  }

  /// The tutor opens over its lesson as the player's Ask opens it: the player's own panel, reading
  /// the same lesson.
  private func page(_ screen: Screen, clients: APIClientFactory, cache: AppCache) async throws
    -> AnyView
  {
    switch screen {
    case .today:
      return AnyView(NavigationStack { TodayScreen() })
    case .upNext:
      return AnyView(SessionScreen())
    case .chapter:
      return AnyView(
        NavigationStack { ChapterScreen(chapterId: GoalConnectionServer.chapterId) })
    case .tutor:
      let api = LessonPlayerAPI(clients: clients)
      let lesson: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in
        try await api.getLesson(id: GoalConnectionServer.lessonId, token: nil)
      }
      let preferences: Resource<LearningPreferences> = cache.resource(audience: .signedIn) {
        _ in nil
      }
      let store = LessonPlayerStore(
        lessonId: GoalConnectionServer.lessonId, studySessionId: nil, activated: true, api: api,
        cache: cache, preferences: preferences, lessonResource: lesson)
      await store.load()
      let state = try XCTUnwrap(store.state, "The lesson didn't open")
      XCTAssertNotNil(state.currentStep)

      return AnyView(
        LessonPlayerScreen(lessonId: GoalConnectionServer.lessonId)
          .sheet(isPresented: .constant(true)) {
            LessonAskPanel(store: store, isBeside: false)
              .zoonkSheet()
          })
    }
  }

  /// What the window draws once two frames in a row are the same, so a list still settling or a
  /// sheet still rising isn't pictured.
  private func settledPicture(_ window: UIWindow) async throws -> Data {
    var last = try picture(window)

    for _ in 0..<20 {
      try await Task.sleep(for: .milliseconds(400))
      let next = try picture(window)

      if next == last {
        return next
      }

      last = next
    }

    return last
  }

  private func picture(_ window: UIWindow) throws -> Data {
    let format = UIGraphicsImageRendererFormat()
    format.scale = 3
    let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
      window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
    }
    return try XCTUnwrap(image.pngData())
  }

  private func measure(_ name: String, in folder: URL) throws {
    guard LayoutCapture.isOn else { return }

    let shot = "goal-connection-\(name)"
    let measured = folder.appending(path: "measured")
    try FileManager.default.createDirectory(at: measured, withIntermediateDirectories: true)
    var capture = LayoutCaptureWriter.capture(
      scenario: shot, screen: shot, picture: measured.appending(path: "\(shot)-phone-light.png"))
    XCTAssertNil(capture["error"], "\(shot): \(capture["error"] ?? "")")

    var picture = try XCTUnwrap(capture["picture"] as? [String: Any])
    picture["build"] = capture["build"]
    capture["picture"] = picture
    try JSONSerialization.data(withJSONObject: capture, options: [.sortedKeys, .prettyPrinted])
      .write(to: measured.appending(path: "\(shot)-phone-light.json"))
  }
}

/// A narrow goal's day: one lesson done, the next with what it settles in the learner's question,
/// a later one with its own, and a review.
private enum GoalConnectionDay {
  static let ferritin =
    "Ferritin is how you tell iron deficiency apart in heart failure, where inflammation raises it."
  static let transferrin =
    "It catches iron deficiency that a normal ferritin hides in heart failure."

  static func today() throws -> TodayView {
    func decode<Value: Decodable>(_ json: String) throws -> Value {
      try JSONDecoder().decode(Value.self, from: Data(json.utf8))
    }

    let blocks = [
      block(
        position: 0, kind: "learn", status: "completed", title: "Suspect anemia in heart failure",
        subject: "Cardiology", lessonId: "00000000-0000-4000-8000-0000000000b0"),
      block(
        position: 1, kind: "learn", title: "What ferritin measures", subject: "Hematology",
        lessonId: GoalConnectionServer.lessonId, chapterId: GoalConnectionServer.chapterId,
        canTestOut: true,
        canDo: "Tell iron deficiency apart from the anemia of inflammation",
        goalConnection: ferritin),
      block(
        position: 2, kind: "learn", title: "Transferrin saturation", subject: "Hematology",
        lessonId: "00000000-0000-4000-8000-0000000000b2", goalConnection: transferrin),
      block(position: 3, kind: "review", title: nil, subject: nil, minutes: 3),
    ]

    return TodayView(
      allowance: nil, earlierWork: [], exam: nil, examChoice: nil, focusTest: nil,
      goal: try decode(
        #"{"dateEstimated":false,"daysLeft":null,"id":"\#(PageServer.goalID)","kind":"learn","title":"Iron deficiency in heart failure"}"#
      ),
      insight: nil, mockFunding: nil, notice: nil, planChange: nil, progress: nil,
      session: try decode(
        """
        {"blocks":[\(blocks.joined(separator: ","))],"brainPower":0,"catchUp":null,
        "current":true,"dayEndsAt":1893456000000,"emptyDay":null,
        "examAccess":{"includesMockExams":true},"examTomorrow":false,
        "extraTime":{"available":false,"lessons":[],"minutes":10,"reason":null},
        "freshStart":null,"hyperdrive":{"level":1,"streak":0},
        "fullMeal":{"bonus":50,"earned":false,"ready":false},
        "goalId":"\(PageServer.goalID)","id":"00000000-0000-4000-8000-000000000051",
        "lessonsComing":false,"lessonsToPrepare":false,"localDate":"2026-12-05",
        "minutes":{"dailyGoal":15,"done":4,"left":11,"planned":15},"missions":[],
        "nextPosition":1,"pauseSuggested":false,"sessionBar":{"completed":1,"total":4},
        "state":"underway","week":{"days":[],"nextStudyDate":null},"status":"active"}
        """),
      sourceChange: nil, studiedToday: true, suggestedGoal: nil, uploadRequest: nil,
      weeklyActivities: nil)
  }

  private static func block(
    position: Int, kind: String, status: String = "pending", title: String?, subject: String?,
    lessonId: String? = nil, chapterId: String? = nil, canTestOut: Bool = false,
    canDo: String? = nil, goalConnection: String? = nil, minutes: Int = 4
  ) -> String {
    let lesson = lessonId == nil ? "null" : #"{"setAside":false,"status":"ready"}"#
    let capsules = kind == "review" ? #"[{"questions":3,"title":"Ferritin"}]"# : "[]"

    return """
      {"id":"00000000-0000-4000-8000-00000000006\(position)","answered":0,"areaId":null,
      "areas":[],"brainPower":0,"canDo":\(json(canDo)),"canTestOut":\(canTestOut),
      "capsules":\(capsules),"chapterId":\(json(chapterId)),"checkpoint":null,
      "estimatedBrainPower":5,"estimatedMinutes":\(minutes),"extra":false,"fullReview":false,
      "goalConnection":\(json(goalConnection)),"kind":"\(kind)","lesson":\(lesson),
      "lessonId":\(json(lessonId)),"maps":null,"mistakesOnly":false,"netScored":false,
      "opensInPlayer":\(kind == "learn"),"oftenTested":false,"planItemId":null,
      "planItemKey":null,"position":\(position),"preparing":false,
      "questions":\(kind == "review" ? 3 : 0),"refresh":false,"reinforcement":false,
      "screen":"\(kind == "learn" ? "lesson" : "session")","status":"\(status)",
      "subject":\(json(subject)),"title":\(json(title)),"topics":[],"waitReason":null,
      "weakest":false}
      """
  }

  private static func json(_ value: String?) -> String {
    value.map { #""\#($0)""# } ?? "null"
  }
}

/// The chapter, the lesson and its empty tutor thread; anything else fails.
private struct GoalConnectionServer: ClientTransport {
  static let chapterId = "00000000-0000-4000-8000-0000000000c1"
  static let lessonId = "00000000-0000-4000-8000-0000000000b1"

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    let json: String

    switch operationID {
    case "getGoalChapter": json = Self.chapter
    case "getChapterMindMap": json = Self.mindMap
    case "getLibraryLesson": json = Self.lesson
    case "getLessonQuestionThread": json = "null"
    default: throw APIError.network
    }

    return (
      HTTPResponse(status: .ok, headerFields: [.contentType: "application/json"]), HTTPBody(json)
    )
  }

  private static func lessonRow(
    _ number: Int, _ title: String, state: String, goalConnection: String? = nil
  ) -> String {
    #"""
    {"goalConnection":\#(goalConnection.map { "\"\($0)\"" } ?? "null"),
     "lessonId":"00000000-0000-4000-8000-0000000000d\#(number)","minutes":4,"plan":"planned",
     "skillIds":[],"state":"\#(state)","title":"\#(title)","written":true}
    """#
  }

  private static let chapter = """
    {"chapter":{"chapterId":"\(chapterId)","level":"beginner","position":2,"state":"current",
     "subject":null,"title":"Iron studies in heart failure"},
     "counts":{"fading":0,"learning":1,"mastered":0,"new":3,"solid":0,"total":4},
     "goal":{"displayName":"Iron deficiency in heart failure","id":"\(PageServer.goalID)",
       "kind":"learn","title":"Iron deficiency in heart failure"},
     "lessons":[
       \(lessonRow(1, "What ferritin measures", state: "done")),
       \(lessonRow(2, "Ferritin when inflammation is high", state: "next",
         goalConnection: GoalConnectionDay.ferritin)),
       \(lessonRow(3, "Transferrin saturation", state: "upcoming",
         goalConnection: GoalConnectionDay.transferrin)),
       \(lessonRow(4, "Reading TSAT with ferritin", state: "upcoming")),
       \(lessonRow(5, "Identify iron deficiency in heart failure", state: "upcoming"))],
     "mistakes":{"open":0},"nextChapterId":null,"skills":[],"summaries":[],
     "testOut":{"available":false}}
    """

  private static let mindMap = """
    {"chapterId":"\(chapterId)","image":null,"lessonsToWrite":0,"outline":null,"position":2,
     "saved":false,"status":"unavailable","title":"Iron studies in heart failure"}
    """

  private static let lesson = #"""
    {"status":"ready","goalConnection":"\#(GoalConnectionDay.ferritin)",
     "tutorSuggestions":[{"id":"simpler","label":"Explain it more simply"},
       {"id":"deeper","label":"I want to go deeper"},
       {"id":"example","label":"Give me another example"}],
     "lesson":{"id":"\#(lessonId)","title":"What ferritin measures","description":"",
       "estimatedMinutes":4,"language":"en","canDo":null,"chapter":null,"level":"beginner",
       "skills":[],"summary":null,"targetLanguage":null,"steps":[
         {"id":"00000000-0000-4000-8000-0000000000e1","position":0,"kind":"explanation",
          "content":{"title":"Ferritin stores iron",
            "text":"Ferritin is the protein that holds iron inside cells. A little of it leaks into the blood, so a blood test of ferritin tells you how much iron the body has stored."}},
         {"id":"00000000-0000-4000-8000-0000000000e2","position":1,"kind":"explanation",
          "content":{"title":null,"text":"Inflammation raises ferritin too."}}]}}
    """#
}
