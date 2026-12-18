import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

/// Review pictures of a lesson's question with "From the lesson", before and after its check, on
/// iPads in portrait and landscape and on a phone, written only on demand:
/// `TEST_RUNNER_ZOONK_SHOTS=<folder> make -C apps/apple test ONLY_TESTING=ZoonkTests/IPadLessonLayoutShots`.
@MainActor
final class IPadLessonLayoutShots: XCTestCase {
  func testWritesPictures() async throws {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write them")
    }
    try await readsWhatVoiceOverReads()
    let folder = URL(fileURLWithPath: path)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)

    let sizes: [(String, CGSize)] = [
      ("ipad13-portrait", CGSize(width: 1032, height: 1376)),
      ("ipad13-landscape", CGSize(width: 1376, height: 1032)),
      ("ipad-mini-portrait", CGSize(width: 744, height: 1133)),
      ("ipad-mini-landscape", CGSize(width: 1133, height: 744)),
      ("phone", CGSize(width: 402, height: 874)),
    ]

    for (name, size) in sizes {
      let dependencies = AppDependencies(
        clients: APIClientFactory(
          baseURL: URL(string: "https://api.zoonk.test")!, transport: ShareLessonServer()),
        session: .preview(account: .planTestAccount), imageLoader: .live(),
        subscriptionStore: .live(), learnerSummaryAPI: OneGoalSummary(kind: .learn))
      await dependencies.learnerSummaryStore.summary.load()
      let window = try show(
        LessonPlayerScreen(lessonId: ShareLessonServer.lessonId)
          .environment(\.isTaskScreen, true)
          .environment(AppRouter())
          .appDependencies(dependencies)
          .zoonkStyles()
          .measuresWindow()
          .preferredColorScheme(.light))
      window.overrideUserInterfaceStyle = .light
      window.frame = CGRect(origin: .zero, size: size)
      window.rootViewController?.traitOverrides.horizontalSizeClass =
        size.width > 700 ? .regular : .compact
      window.rootViewController?.traitOverrides.verticalSizeClass =
        size.height > 700 ? .regular : .compact
      try await waitForLayout(in: window)
      try await Task.sleep(for: .milliseconds(1500))

      XCTAssertTrue(press("Continue", in: window), name)
      try await Task.sleep(for: .milliseconds(1200))
      try save(window, to: folder.appending(path: "\(name)-1-question.png"))

      XCTAssertTrue(
        press("It's reinvested in the company you partly own", in: window, button: false), name)
      try await Task.sleep(for: .milliseconds(500))
      XCTAssertTrue(press("Check", in: window), name)
      try await Task.sleep(for: .milliseconds(1500))
      try save(window, to: folder.appending(path: "\(name)-2-checked.png"))
      window.isHidden = true
    }
  }

  private func save(_ window: UIWindow, to file: URL) throws {
    let format = UIGraphicsImageRendererFormat()
    format.scale = 2
    let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
      window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
    }
    try XCTUnwrap(image.pngData()).write(to: file)
  }

  private func press(_ label: String, in window: UIWindow, button: Bool = true) -> Bool {
    let ready = accessibilityElements(in: window).last {
      $0.accessibilityLabel?.hasPrefix(label) == true && $0.isAccessibilityElement
        && !$0.accessibilityTraits.contains(.notEnabled)
        && (!button || $0.accessibilityTraits.contains(.button))
    }
    return ready?.accessibilityActivate() ?? false
  }
}

private struct ShareLessonServer: ClientTransport {
  static let lessonId = "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4c00"

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    let json: String
    var status = HTTPResponse.Status.ok

    switch operationID {
    case "getLibraryLesson": json = Self.lesson
    case "createLibraryLessonStart":
      status = .created
      json =
        #"{"answers": [], "hyperdrive": {"knownStepIds": [], "streak": 0}, "optionalStepIds": [], "replay": false, "saved": false, "sessionId": null, "runId": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4c77", "startedAt": "2026-12-18T09:00:00.000Z"}"#
    case "createStepCheck":
      json =
        #"{"checked": true, "correctAnswer": null, "corrections": [], "expected": null, "feedback": null, "isCorrect": true, "keyPoints": null, "savedMistake": false, "score": null, "spelling": null}"#
    default: throw APIError.network
    }

    return (
      HTTPResponse(status: status, headerFields: [.contentType: "application/json"]),
      HTTPBody(json)
    )
  }

  static let lesson = #"""
    {"status": "ready", "tutorSuggestions": [], "goalConnection": null, "lesson": {
      "id": "\#(lessonId)", "title": "What you own when you buy a share",
      "description": "", "language": "en", "canDo": null, "chapter": null,
      "level": "beginner", "skills": [], "summary": null, "targetLanguage": null,
      "readingScript": null, "scriptChoices": [], "steps": [
        {"id": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4c01", "position": 0, "kind": "explanation",
         "content": {"title": "Your slice of the profit",
           "text": "The bakery chain made **$50 million** in profit this year and has 10 million shares. You own 1,000 shares, so $5,000 of the profit is yours. It isn't in your pocket, though: the company decides how much to pay out as dividends and how much to reinvest."}},
        {"id": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4c02", "position": 1, "kind": "check",
         "content": {"question": "The bakery chain keeps all of this year's profit to open new stores. What happened to your share of the profit?",
           "basis": null, "context": null, "visual": null, "options": [
           {"id": "a", "isCorrect": true, "reason": "Right. Profit that isn't paid out stays in the company, and you own a slice of the company.", "text": "It's reinvested in the company you partly own"},
           {"id": "b", "isCorrect": false, "reason": "It isn't lost: the company still has it.", "text": "It's lost"},
           {"id": "c", "isCorrect": false, "reason": "Profit belongs to the owners, not the lender.", "text": "It goes to the bank that lent the company money"}]}},
        {"id": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4c03", "position": 2,
         "kind": "summary", "content": {"ideas": [{"text": "Profit kept in the company is still partly yours."}]}}]}}
    """#
}
