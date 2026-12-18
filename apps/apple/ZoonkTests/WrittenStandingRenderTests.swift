import SwiftUI
import XCTest

@testable import Zoonk

/// Review renders of written estimates and answers, written only on demand:
/// `TEST_RUNNER_ZOONK_SHOTS=<folder> make -C apps/apple test-mac ONLY_TESTING=ZoonkTests/WrittenStandingRenderTests`.
/// On a simulator (`make test`) with `TEST_RUNNER_ZOONK_LAYOUT_CAPTURE=1`, the level grade a zero
/// rule zeroes is also measured into the folder's `measured/`, as `pnpm verify:alignment` reads a render.
@MainActor
final class WrittenStandingRenderTests: XCTestCase {
  private static let states: [(name: String, standing: String, range: String)] = [
    ("met", "met", #"{"low":56,"high":63}"#),
    ("below", "below", #"{"low":41,"high":47}"#),
    ("overlaps", "overlaps", #"{"low":47,"high":54}"#),
    ("unmeasured", "unmeasured", #"{"low":56,"high":63}"#),
    ("no-estimate", "unmeasured", "null"),
  ]

  private static let prompt = """
    {"charactersPerLine":87,"keySource":"notice","lines":30,"maxCharactersPerLine":160,\
    "minimumWords":30,"points":100,"taskKey":"q1","title":"Internal and external control",\
    "criteria":[{"id":"c1","name":"Argument","points":40},\
    {"id":"c2","name":"Cohesion","points":30},{"id":"c3","name":"Language","points":30}]}
    """

  func testWritesRenders() async throws {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write them")
    }

    let folder = URL(fileURLWithPath: path)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let store = ExamStore(
      api: ExamAPI(
        clients: APIClientFactory(
          baseURL: URL(string: "https://api.zoonk.test")!, transport: PageServer(holding: nil))),
      cache: AppCache(session: .preview(account: .planTestAccount)))

    let mock = try decode(
      MockView.self,
      """
      {"blockId":"mock","certificates":[],"essays":[],"examDocument":"guide","leftOut":[],\
      "minutes":235,"mistakes":[],"number":1,"practiceAvailable":false,"purpose":"planned",\
      "questions":20,"review":[],"scoring":"raw","sections":[],"status":"finished",\
      "trueFalseLabels":"trueFalse","sizeSource":{"material":false,"questions":"notice","time":"notice"},\
      "scoreNotes":{"counts":"rawPoints","relative":false,"total":{"low":24,"high":28,"max":45},\
      "scale":{"max":100,"min":0,"passScore":36,"score":70,"range":{"low":68,"high":72}}},\
      "settling":false,"result":{"areas":[],"blank":0,"correct":8,"minutesUsed":150,"plannedMinutes":235,"topics":[],\
      "total":20,"unansweredAtTimeout":0,"points":{"asked":28,"earned":16,"max":28,"parts":[],\
      "unjudged":[],"written":[{"name":"Written test","max":17,"range":{"low":8,"high":12},"tasks":[]}]}}}
      """)
    let result = try XCTUnwrap(mock.result)
    try await write(
      ZoonkList {
        MockScoreSections(view: mock, result: result, part: .score)
        MockScoreSections(view: mock, result: result, part: .details)
      },
      height: 640, to: folder.appending(path: "ios-mock-converted.png"))

    var pending = mock
    pending.scoreNotes.total = nil
    pending.scoreNotes.scale?.range = nil
    pending.scoreNotes.scale?.score = nil
    var waiting = result
    waiting.points?.written?[0].pending = true
    waiting.points?.written?[0].range = nil
    pending.result = waiting
    try await write(
      ZoonkList { MockScoreSections(view: pending, result: waiting, part: .score) },
      height: 380, to: folder.appending(path: "ios-mock-pending.png"))

    for state in Self.states {
      let part = """
        {"name":"Written test","max":100,"minimum":{"unit":"points","value":50},\
        "range":\(state.range),"standing":"\(state.standing)","scale":"points","decimals":0,\
        "tasks":[{"key":"q1","name":"Question 1","max":100,"range":\(state.range)}]}
        """
      var projection = try decode(
        WrittenProjection.self,
        """
        {"objective":{"low":62,"high":68},"objectiveMax":100,"max":200,"objectiveSource":"\(state.range == "null" ? "short" : "full")",\
        "parts":[\(part)]}
        """)
      if let objective = projection.objective, let writing = projection.parts.first?.range {
        projection.combined = WritingRange(
          high: objective.high + writing.high, low: objective.low + writing.low)
      }
      try await write(
        ZoonkList { WrittenProjectionSections(projection: projection, goalId: "goal", mocks: 2) }
          .environment(store).environment(AppRouter()),
        height: 600, to: folder.appending(path: "ios-overview-\(state.name).png"))

      let objective = """
        "asked":260,"earned":182,"max":260,"met":true,"projected":null,"short":null
        """
      let points = try decode(
        MockPoints.self,
        """
        {\(objective),"minimum":{"unit":"points","value":130},"unjudged":[],\
        "parts":[{\(objective),"minimum":{"unit":"points","value":130},"name":"Objective test",\
        "qualifying":false}],"written":[\(part.replacingOccurrences(of: "Written test", with: "Discursive test"))]}
        """)
      let combined = points.written?.first?.range.map {
        MockScoreNotes.Total(high: 182 + $0.high, low: 182 + $0.low, max: 360)
      }
      try await write(
        ZoonkList { MockPointsSection(points: points, total: combined) },
        height: 360, to: folder.appending(path: "ios-mock-\(state.name).png"))

      let subject = try decode(
        GoalPlan.WrittenPractice.Subject.self,
        #"{"answers":[],"trend":[],"decimals":0,"scale":"points","points":\#(part)}"#)
      try await write(
        ZoonkList { SubjectWrittenSections(written: subject) }.environment(AppRouter()),
        height: 420, to: folder.appending(path: "ios-subject-\(state.name).png"))
    }

    let rewritten = try decode(
      GoalPlan.WrittenPractice.Subject.self,
      """
      {"answers":[{"attemptId":"first","date":"2026-11-19","max":30,"range":{"low":2,"high":2},\
      "latestRewrite":{"range":{"low":21,"high":21}},\
      "taskKey":"q1","title":"Internal and external control"},\
      {"attemptId":"second","date":"2026-11-18","max":70,"range":{"low":45,"high":46},\
      "taskKey":"q2","title":"Accountability of public managers"},\
      {"attemptId":"third","date":"2026-11-17","criteria":{"complete":2,"total":3},"range":null,\
      "taskKey":"q3","title":"Paragraph with a cause and an example"}],\
      "trend":[{"date":"2026-11-17","contentShare":0.4,"presentationShare":0.5,"errors":6},\
      {"date":"2026-11-18","contentShare":0.6,"presentationShare":0.7,"errors":4},\
      {"date":"2026-11-19","contentShare":0.1,"presentationShare":null,"errors":2}],"scale":"points","points":{"name":"Written test","max":30,"range":{"low":2,"high":2},"tasks":[]}}
      """)
    try await write(
      ZoonkList { SubjectWrittenSections(written: rewritten) }.environment(AppRouter()),
      height: 900, to: folder.appending(path: "ios-rewrite-history.png"))

    let cguPrompt = try decode(
      WritingPrompt.self,
      Self.prompt.replacingOccurrences(of: #""points":100"#, with: #""points":70"#))
    for (name, zeroReason, total) in [
      ("points", "null", 48.01),
      ("zero", #""An answer that is off topic or blank scores zero""#, 0),
    ] {
      let grade = try decode(
        WritingResult.self,
        """
        {"kind":"points","criteria":[{"comment":"Mentions both.","id":"c1","level":"partial",\
        "name":"Argument","quote":null}],"errors":[],"ignoredFrom":null,"nextStep":null,\
        "progress":null,"content":{"high":\(total),"low":\(total)},"deduction":{"high":0,"low":0},\
        "max":70,"decimals":0,"rows":[{"earned":\(total == 0 ? 0 : 14.67),"id":"c1","max":22,"decimals":0}],\
        "total":{"high":\(total),"low":\(total)},"zeroReason":\(zeroReason),\
        "guide":{"steps":[{"kind":"score","comment":null}]}}
        """)
      if name == "points" {
        var question = cguPrompt
        question.points = 30
        var first = grade
        first.points?.total = WritingRange(high: 2, low: 2)
        first.points?.max = 30
        var latest = grade
        latest.points?.max = 30
        latest.points?.total = WritingRange(high: 21, low: 21)
        latest.points?.content = WritingRange(high: 21, low: 21)
        latest.points?.rows[0].earned = 21
        latest.points?.rows[0].max = 30
        latest.progress = .init(fixed: [], persists: ["c1"])
        try await write(
          walkScreen(
            .score, grade: latest, prompt: question, text: "Transparency matters.",
            firstDraft: first),
          height: 850, to: folder.appending(path: "ios-rewrite.png"))
      }
      try await write(
        walkScreen(.everything, grade: grade, prompt: cguPrompt, text: "Transparency matters."),
        height: 900, to: folder.appending(path: "ios-result-\(name).png"))
    }

    let levels = try decode(
      WritingResult.self,
      """
      {"kind":"levels","criteria":[{"comment":"Loose.","id":"c1","level":"partial","name":"Argument","quote":null},\
      {"comment":"Linked.","id":"c2","level":"strong","name":"Cohesion","quote":null},\
      {"comment":"Few slips.","id":"c3","level":"strong","name":"Language","quote":null}],\
      "errors":[],"ignoredFrom":null,"nextStep":null,"progress":null,"guide":{"steps":[]}}
      """)
    let prompt = try decode(WritingPrompt.self, Self.prompt)
    try await write(
      walkScreen(.everything, grade: levels, prompt: prompt, text: "Cities grow."),
      height: 1100, to: folder.appending(path: "ios-result-levels.png"))

    let zeroed = try decode(
      WritingResult.self,
      """
      {"kind":"levels","criteria":[{"comment":"Clear.","id":"c1","level":"complete","name":"Argument","quote":null},\
      {"comment":"Linked.","id":"c2","level":"complete","name":"Cohesion","quote":null},\
      {"comment":"Few slips.","id":"c3","level":"strong","name":"Language","quote":null}],\
      "errors":[],"ignoredFrom":null,"progress":null,\
      "nextStep":{"criterionId":"","example":null,"kind":"zero","quote":null,"text":"","title":null},\
      "zeroKind":"identification","guide":{"steps":[{"kind":"score","comment":null},{"kind":"zero"}]},\
      "zeroReason":"An answer with a name, a signature or any other mark that identifies the candidate scores zero."}
      """)
    try await write(
      walkScreen(
        .score, grade: zeroed, prompt: prompt, text: "Cities grow.\nSigned by Maria Silva"),
      height: 844, to: folder.appending(path: "ios-result-levels-zero.png"),
      measuredAs: "written-result-levels-zero")

    let line = "Control keeps public power accountable. "
    for (name, lines) in [("fits", 20), ("may-not-fit", 36), ("over", 60)] {
      let essay = try decode(
        EssayView.self,
        """
        {"blockId":"00000000-0000-4000-8000-0000000000b1","context":null,"drafts":[],"draft":null,\
        "goalId":null,"gradesLeft":6,"itemId":"00000000-0000-4000-8000-0000000000e1","pacing":{"minutes":70,"source":"estimated"},"question":"Write it.",\
        "sessionId":"01a1fac7-1f46-7548-a88d-e54152b01cad","status":"active","writing":\(Self.prompt)}
        """)
      let writer = EssayWriter(store: store, view: essay, admissionId: nil, defaults: ownDefaults())
      writer.write(String(repeating: line, count: lines * 87 / line.count))
      try await write(
        NavigationStack { WritingEditorPage(writer: writer, essay: essay, onSend: {}) },
        height: 844, to: folder.appending(path: "ios-counter-\(name).png"))
    }

    let text = String(repeating: line, count: 60 * 87 / line.count)
    let past = WritingLines.count(
      text, charactersPerLine: 87, maxCharactersPerLine: 160, limit: 30
    ).ignoredFrom
    let cut = try decode(
      WritingResult.self,
      WritingLinesTests.levels(ignoredFrom: past, errors: "[]"))
    try await write(
      ZoonkList { WritingMarkedText(grade: cut, lines: prompt.lines, text: text) },
      height: 1600, to: folder.appending(path: "ios-result-not-read.png"))
  }

  private func walkScreen(
    _ screen: WritingWalkScreen, grade: WritingResult, prompt: WritingPrompt, text: String,
    firstDraft: WritingResult? = nil
  ) -> some View {
    WritingWalk(
      grade: grade, prompt: prompt, text: text, firstDraft: firstDraft, itemId: "item",
      reported: .result, opened: .constant([])
    )
    .page(screen, allFeedback: nil)
  }

  private func write(
    _ view: some View, height: Double, to file: URL, measuredAs shot: String? = nil
  ) async throws {
    let window = try show(
      view.environment(AppRouter()).appDependencies(.hosted()).zoonkStyles())
    window.frame = CGRect(x: 0, y: 0, width: 390, height: height)
    try await waitForLayout(in: window)
    try await Task.sleep(for: .milliseconds(600))

    let format = UIGraphicsImageRendererFormat()
    format.scale = 2
    let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
      window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
    }
    try XCTUnwrap(image.pngData()).write(to: file)

    if let shot, LayoutCapture.isOn, !ProcessInfo.processInfo.isMacCatalystApp {
      try measure(shot, in: file.deletingLastPathComponent())
    }

    window.isHidden = true
  }

  private func measure(_ shot: String, in folder: URL) throws {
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

  private func decode<Value: Decodable>(_ type: Value.Type, _ json: String) throws -> Value {
    try JSONDecoder().decode(type, from: Data(json.utf8))
  }
}
