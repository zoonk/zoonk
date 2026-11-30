import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

/// Review pictures of a screen this build can't play, in a lesson and in mistake practice, and of a
/// practice with nothing open, written only on demand:
/// `TEST_RUNNER_ZOONK_SHOTS=<folder> make -C apps/apple test ONLY_TESTING=ZoonkTests/UnsupportedStepShots`.
/// With `TEST_RUNNER_ZOONK_LAYOUT_CAPTURE=1`, the light phone pictures are also measured into the
/// folder's `measured/`, as `pr:media adopt` takes a render.
@MainActor
final class UnsupportedStepShots: XCTestCase {
  func testWritesPictures() async throws {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write them")
    }

    let folder = URL(fileURLWithPath: path)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)

    for (name, scheme, size) in [
      ("lesson.light", ColorScheme.light, DynamicTypeSize.large),
      ("lesson.dark", .dark, .large),
      ("lesson.large-text", .light, .accessibility2),
    ] {
      try await write(
        LessonPlayerScreen(lessonId: UnsupportedStepServer.lessonId), scheme: scheme, size: size,
        to: folder.appending(path: "\(name).png"))
    }

    for (name, scheme, size) in [
      ("practice.light", ColorScheme.light, DynamicTypeSize.large),
      ("practice.dark", .dark, .large),
      ("practice.large-text", .light, .accessibility2),
    ] {
      try await write(
        MistakePracticeScreen(), scheme: scheme, size: size,
        to: folder.appending(path: "\(name).png"))
    }

    for (name, scheme) in [("empty.light", ColorScheme.light), ("empty.dark", .dark)] {
      try await write(
        MistakePracticeScreen(), scheme: scheme, size: .large,
        server: UnsupportedStepServer(practice: UnsupportedStepServer.emptyPractice),
        to: folder.appending(path: "\(name).png"))
    }
  }

  private func write(
    _ screen: some View, scheme: ColorScheme, size: DynamicTypeSize,
    server: UnsupportedStepServer = UnsupportedStepServer(), to file: URL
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
      try measure(
        shot.replacingOccurrences(of: ".light", with: ""), in: file.deletingLastPathComponent())
    }

    window.isHidden = true
  }

  private func measure(_ name: String, in folder: URL) throws {
    guard LayoutCapture.isOn else { return }

    let shot = "unsupported-\(name)"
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

/// A lesson that opens on a code runner in a language this build lacks, and by default a practice
/// whose two mistakes are on screens it can't show.
private struct UnsupportedStepServer: ClientTransport {
  static let lessonId = "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
  static let emptyPractice = #"{"trueFalseLabels": "trueFalse", "practice": []}"#

  var practice = Self.unplayablePractice

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    let json: String

    switch operationID {
    case "getLibraryLesson": json = Self.lesson
    case "getCurrentUserMistakePractice": json = practice
    default: throw APIError.network
    }

    return (
      HTTPResponse(status: .ok, headerFields: [.contentType: "application/json"]), HTTPBody(json)
    )
  }

  private static let goStep = #"""
    "kind": "activity", "content": {"template": "codeRunner", "prompt": "Print the sum",
      "check": {"kind": "interaction", "explanation": "It prints 3"},
      "fields": {"language": "go", "editableLines": [1], "expectedOutput": "3", "mistakes": [],
        "starterCode": "fmt.Println(0)", "solution": "fmt.Println(1 + 2)"}}
    """#

  private static let lesson = #"""
    {"status": "ready", "tutorSuggestions": [], "lesson": {
      "id": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a5b", "title": "Adding numbers in code",
      "description": "", "estimatedMinutes": 5, "language": "en", "canDo": null, "chapter": null,
      "level": "beginner", "skills": [], "summary": null, "targetLanguage": null, "steps": [
        {"id": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a51", "position": 0, \#(goStep)},
        {"id": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a52", "position": 1,
         "kind": "explanation", "content": {"title": null, "text": "Code runs top to bottom."}},
        {"id": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a53", "position": 2,
         "kind": "summary", "content": {"ideas": [{"text": "Code runs top to bottom."}]}}]}}
    """#

  private static func entry(_ id: String, step: String) -> String {
    #"""
    {"cause": "misread", "drill": {"kind": "readCarefully", "lesson": null},
     "mistakeId": "\#(id)", "questions": [], "showing": "mistake:\#(id):1",
     "snapshot": {"answer": "0", "question": "Print the sum"}, "tutorAvailable": true,
     "lesson": {"language": "en", "lessonId": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a5b",
       "level": "beginner", "targetLanguage": null,
       "step": {"id": "\#(id)", "position": 0, \#(step)}}}
    """#
  }

  private static let unplayablePractice = """
    {"trueFalseLabels": "trueFalse", "practice": [
      \(entry("0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a61", step: goStep)),
      \(entry("0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a62", step: #""kind": "futureKind", "content": {}"#))]}
    """
}
