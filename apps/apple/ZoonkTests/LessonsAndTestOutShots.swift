import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

/// Review pictures of Your lessons on both tabs, with a plan's subjects as the Completed tab's
/// filter, of a test-out's first question, and of one reopened with every answer saved but no
/// result, written only on demand:
/// `TEST_RUNNER_ZOONK_SHOTS=<folder> make -C apps/apple test-mac ONLY_TESTING=ZoonkTests/LessonsAndTestOutShots`.
@MainActor
final class LessonsAndTestOutShots: XCTestCase {
  func testWritesPictures() async throws {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write them")
    }

    let folder = URL(fileURLWithPath: path)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)

    let dependencies = AppDependencies(
      clients: APIClientFactory(
        baseURL: URL(string: "https://api.zoonk.test")!, transport: LessonsServer()),
      session: .preview(account: .planTestAccount), imageLoader: .live(),
      subscriptionStore: .live(), learnerSummaryAPI: OneGoalSummary(kind: .exam))
    await dependencies.learnerSummaryStore.summary.load()

    for saved in [false, true] {
      try await write(
        NavigationStack { LessonsScreen(opensOnSaved: saved) }
          .appDependencies(dependencies)
          .environment(AppRouter()),
        to: folder.appending(path: "ios-your-lessons-\(saved ? "saved" : "completed").png"))
    }

    let question = PracticeQuestion(
      itemId: "00000000-0000-4000-8000-000000000002", format: .multipleChoice,
      question: "Which part of the cell makes most of its energy?",
      options: ["The nucleus", "The mitochondria", "The cell wall", "The ribosome"])

    for lessons in [4, 1] {
      try await write(
        TestOutRun(
          title: "Test: Cells", sittingID: "sitting", questions: [question, question],
          labels: .trueFalse, lessonsAhead: lessons, given: 0, isPending: false, failures: 0,
          onReport: {}, onAnswer: { _ in }, onRetry: {}, onStop: {}),
        to: folder.appending(path: "ios-test-out-first-question-\(lessons).png"))
    }

    try await write(
      TestOutRun(
        title: "Test: Cells", sittingID: "sitting", questions: [question, question],
        labels: .trueFalse, lessonsAhead: 4, given: 2, isPending: false, failures: 1,
        onReport: {}, onAnswer: { _ in }, onRetry: {}, onStop: {}),
      to: folder.appending(path: "ios-test-out-reopened-unfinished.png"))
  }

  private func write(_ view: some View, to file: URL) async throws {
    let window = try show(view.zoonkStyles().preferredColorScheme(.light))
    window.overrideUserInterfaceStyle = .light
    window.rootViewController?.traitOverrides.horizontalSizeClass = .compact
    window.frame = CGRect(x: 0, y: 0, width: 390, height: 844)
    try await waitForLayout(in: window)
    try await Task.sleep(for: .milliseconds(1500))

    let format = UIGraphicsImageRendererFormat()
    format.scale = 2
    let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
      window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
    }
    try XCTUnwrap(image.pngData()).write(to: file)
    window.isHidden = true
  }
}

private struct LessonsServer: ClientTransport {
  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    guard let json = Self.reads[operationID] else {
      throw APIError.network
    }

    return (
      HTTPResponse(status: .ok, headerFields: [.contentType: "application/json"]), HTTPBody(json)
    )
  }

  private static func lesson(_ id: Int, _ title: String, _ chapter: String) -> String {
    #"{"available":true,"chapterTitle":"\#(chapter)","lessonId":"00000000-0000-4000-8000-00000000010\#(id)","title":"\#(title)""#
  }

  private static let rows = [
    (1, "How cells make energy", "Cells", "biology"),
    (2, "Forces in balance", "Motion", "physics"),
    (3, "Reading a food web", "Ecology", "biology"),
    (4, "Acids and bases", "Reactions", "chemistry"),
  ]

  private static let reads = [
    "listCurrentUserCompletedLessons": #"{"data":["#
      + rows.map {
        lesson($0.0, $0.1, $0.2)
          + #","finishedOn":"2026-12-0\#($0.0)","group":"\#($0.3)","saved":\#($0.0 == 1)}"#
      }
      .joined(separator: ",")
      + #"],"filter":{"groups":[{"key":"biology","lessons":2,"name":"Biology"},{"key":"physics","lessons":1,"name":"Physics"},{"key":"chemistry","lessons":1,"name":"Chemistry"}],"kind":"subjects","total":4},"pagination":{"hasMore":false,"nextCursor":null}}"#,
    "listSavedLessons": #"{"lessons":["#
      + rows.prefix(3).map { lesson($0.0, $0.1, $0.2) + "}" }.joined(separator: ",") + "]}",
  ]
}
