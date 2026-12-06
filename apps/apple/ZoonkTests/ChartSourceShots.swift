import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

/// Review pictures of where a chart's numbers come from (a real table's page, the same chart saved
/// before it had one, and made-up numbers), in a lesson and in mistake practice, written only on
/// demand: `TEST_RUNNER_ZOONK_SHOTS=<folder> make -C apps/apple test ONLY_TESTING=ZoonkTests/ChartSourceShots`.
/// With `TEST_RUNNER_ZOONK_LAYOUT_CAPTURE=1`, the light phone pictures are also measured into the
/// folder's `measured/`, as `pr:media adopt` takes a render.
@MainActor
final class ChartSourceShots: XCTestCase {
  func testWritesPictures() async throws {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write them")
    }

    let folder = URL(fileURLWithPath: path)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)

    let lessons = [
      ("sourced-chart", ChartSourceServer.sourcedChart),
      ("old-sourced-chart", ChartSourceServer.oldSourcedChart),
      ("example-chart", ChartSourceServer.exampleChart),
    ]

    for (shot, visual) in lessons {
      for (name, scheme, size) in [
        ("light", ColorScheme.light, DynamicTypeSize.large),
        ("dark", .dark, .large),
        ("large-text", .light, .accessibility2),
      ] {
        try await write(
          LessonPlayerScreen(lessonId: ChartSourceServer.lessonId), scheme: scheme, size: size,
          server: ChartSourceServer(visual: visual),
          to: folder.appending(path: "\(shot).\(name).png"))
      }
    }

    for (name, scheme) in [("light", ColorScheme.light), ("dark", .dark)] {
      try await write(
        MistakePracticeScreen(), scheme: scheme, size: .large,
        server: ChartSourceServer(visual: ChartSourceServer.sourcedChart),
        to: folder.appending(path: "practice-chart.\(name).png"))
    }
  }

  private func write(
    _ screen: some View, scheme: ColorScheme, size: DynamicTypeSize,
    server: ChartSourceServer, to file: URL
  ) async throws {
    let shot = file.deletingPathExtension().lastPathComponent
    let dependencies = AppDependencies(
      clients: APIClientFactory(
        baseURL: URL(string: "https://api.zoonk.test")!, transport: server),
      session: .preview(account: .planTestAccount), imageLoader: .live(),
      subscriptionStore: .live(), learnerSummaryAPI: OneGoalSummary(kind: .learn))
    await dependencies.learnerSummaryStore.summary.load()
    // A Mac draws them at a phone's width, for review where no iPhone simulator is free.
    let phoneWidth: CGFloat = 402
    let onMac = ProcessInfo.processInfo.isMacCatalystApp
    let window = try show(
      screen
        .frame(width: onMac ? phoneWidth : nil)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .environment(AppRouter())
        .appDependencies(dependencies)
        .zoonkStyles()
        .dynamicTypeSize(size)
        .preferredColorScheme(scheme))
    window.overrideUserInterfaceStyle = scheme == .dark ? .dark : .light
    try await waitForLayout(in: window)
    try await Task.sleep(for: .milliseconds(1500))

    let format = UIGraphicsImageRendererFormat()
    format.scale = 3
    var bounds = window.bounds
    if onMac { bounds.size.width = phoneWidth }
    let image = UIGraphicsImageRenderer(bounds: bounds, format: format).image { _ in
      window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
    }
    try XCTUnwrap(image.pngData()).write(to: file)

    if !onMac, scheme == .light, size == .large {
      try writeMeasuredRender(
        shot.replacingOccurrences(of: ".light", with: ""), in: file.deletingLastPathComponent())
    }

    window.isHidden = true
  }
}

/// A lesson that opens on a chart, and a practice whose one mistake is a question about it.
private struct ChartSourceServer: ClientTransport {
  static let lessonId = "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4b5b"

  private static let literacy = #"""
    "kind": "chart", "chart": "bar", "axisStart": null,
    "title": "Literacy rate of people aged 15 or older, by region, 2022",
    "categoryLabel": "Region", "valueLabel": "Literacy rate", "unit": "%",
    "categories": ["North", "Northeast", "Southeast", "South", "Central-West"],
    "series": [{"name": "Literacy rate", "values": [91.84, 85.79, 96.08, 96.55, 94.94]}],
    "source": "IBGE, Censo Demográfico 2022"
    """#

  static let sourcedChart =
    "{\(literacy), \"sourceUrl\": \"https://sidra.ibge.gov.br/tabela/10091\"}"

  static let oldSourcedChart = "{\(literacy)}"

  static let exampleChart = #"""
    {"kind": "chart", "chart": "bar", "axisStart": 75, "title": "Average score by class",
     "categoryLabel": "Class", "valueLabel": "Average score", "unit": null,
     "categories": ["A", "B", "C"], "series": [{"name": "Average score", "values": [78, 80, 83]}],
     "source": null}
    """#

  let visual: String

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    let json: String

    switch operationID {
    case "getLibraryLesson": json = lesson
    case "getCurrentUserMistakePractice": json = practice
    default: throw APIError.network
    }

    return (
      HTTPResponse(status: .ok, headerFields: [.contentType: "application/json"]), HTTPBody(json)
    )
  }

  private var lesson: String {
    #"""
    {"status": "ready", "tutorSuggestions": [], "lesson": {
      "id": "\#(Self.lessonId)", "title": "Reading charts",
      "description": "", "estimatedMinutes": 4, "language": "en", "canDo": null, "chapter": null,
      "level": "intermediate", "skills": [], "summary": null, "targetLanguage": null, "steps": [
        {"id": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4b51", "position": 0, "kind": "explanation",
         "content": {"title": "Read the frame before the bars",
           "text": "Before comparing bars, read the title, the unit and the source.",
           "visual": \#(visual)}},
        {"id": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4b52", "position": 1,
         "kind": "summary", "content": {"ideas": [{"text": "Read the frame before the bars."}]}}]}}
    """#
  }

  private var practice: String {
    let id = "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4b61"

    return #"""
      {"trueFalseLabels": "trueFalse", "practice": [
        {"cause": "misread", "drill": {"kind": "readCarefully", "lesson": null},
         "mistakeId": "\#(id)", "questions": [], "showing": "mistake:\#(id):1",
         "snapshot": {"answer": "North", "question": "Which region had the lowest rate?"},
         "tutorAvailable": true,
         "lesson": {"language": "en", "lessonId": "\#(Self.lessonId)",
           "level": "intermediate", "targetLanguage": null,
           "step": {"id": "\#(id)", "position": 0, "kind": "check", "content": {
             "question": "In 2022, which region had the lowest literacy rate?", "basis": null,
             "options": [
               {"id": "northeast", "isCorrect": true, "reason": "Its bar is the shortest.",
                "text": "Northeast"},
               {"id": "north", "isCorrect": false, "reason": "The North is second lowest.",
                "text": "North"},
               {"id": "south", "isCorrect": false, "reason": "The South is highest.",
                "text": "South"}],
             "visual": \#(visual)}}}}]}
      """#
  }
}
