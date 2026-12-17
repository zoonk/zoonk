import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

/// Review pictures of the mock exam chooser, written only on demand:
/// `TEST_RUNNER_ZOONK_SHOTS=<folder> make -C apps/apple test ONLY_TESTING=ZoonkTests/MockChooserShots`
/// (an iPad destination for the regular width). An exam of two tests and nine subjects, some sat and
/// some not, before a pick, with one, and once Start found today's gradings used; and an exam held
/// over two days.
@MainActor
final class MockChooserShots: XCTestCase {
  func testWritesPictures() async throws {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write them")
    }

    let folder = URL(fileURLWithPath: path)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    try await readsWhatVoiceOverReads()
    let device = UIDevice.current.userInterfaceIdiom == .pad ? "tablet" : "phone"

    let shots: [(String, String, ColorScheme, DynamicTypeSize, [String])] = [
      ("tests", MockOptionsTransport.tests, .light, .large, []),
      ("tests-dark", MockOptionsTransport.tests, .dark, .large, []),
      ("tests-picked", MockOptionsTransport.tests, .light, .large, ["Public Ethics"]),
      ("tests-picked-dark", MockOptionsTransport.tests, .dark, .large, ["Public Ethics"]),
      (
        "tests-large-text", MockOptionsTransport.tests, .light, .accessibility3, ["Objective tests"]
      ),
      (
        "tests-gradings-used", MockOptionsTransport.tests, .light, .large,
        ["Written test", "Start"]
      ),
      ("days", MockOptionsTransport.days, .light, .large, ["Day 1"]),
    ]

    for (shot, json, scheme, size, taps) in shots {
      let dependencies = AppDependencies(
        clients: APIClientFactory(
          baseURL: URL(string: "https://api.zoonk.test")!,
          transport: MockOptionsTransport(json: json)),
        session: .preview(account: .planTestAccount), imageLoader: .live(),
        subscriptionStore: .live(), learnerSummaryAPI: OneGoalSummary(kind: .exam))
      await dependencies.learnerSummaryStore.summary.load()

      let window = try show(
        NavigationStack { MockChooserScreen() }
          .appDependencies(dependencies)
          .environment(AppRouter())
          .zoonkStyles()
          .dynamicTypeSize(size)
          .preferredColorScheme(scheme)
          .measuresWindow())
      window.overrideUserInterfaceStyle = scheme == .dark ? .dark : .light
      try await waitForLayout(in: window)
      try await Task.sleep(for: .seconds(1))

      for tap in taps {
        try await activate(where: { $0.hasPrefix(tap) }, in: window)
        try await Task.sleep(for: .milliseconds(600))
      }

      let name = "mock-chooser-\(shot)-\(device)"
      try picture(of: window).write(to: folder.appending(path: "\(name).png"))
      try spoken(in: window).joined(separator: "\n")
        .write(to: folder.appending(path: "\(name).txt"), atomically: true, encoding: .utf8)
      window.isHidden = true
    }
  }

  private func picture(of window: UIWindow) throws -> Data {
    let format = UIGraphicsImageRendererFormat()
    format.scale = 3
    let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
      window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
    }
    return try XCTUnwrap(image.pngData())
  }
}

private struct MockOptionsTransport: ClientTransport {
  let json: String

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    switch operationID {
    case "listMocks":
      return (
        HTTPResponse(status: .ok, headerFields: [.contentType: "application/json"]),
        HTTPBody(json)
      )
    case "startAnytimeMock":
      let tomorrow = Date.now.addingTimeInterval(86_400).formatted(.iso8601.year().month().day())
      return (
        HTTPResponse(status: .tooManyRequests, headerFields: [.contentType: "application/json"]),
        HTTPBody(#"{"status":"limitReached","returnsOn":"\#(tomorrow)"}"#)
      )
    default:
      return (HTTPResponse(status: .noContent), nil)
    }
  }

  private static func option(
    _ kind: String, area: String? = nil, day: Int? = nil, minutes: Int, questions: Int,
    lastPercent: Int? = nil, sections: String? = nil, written: [String] = []
  ) -> String {
    let area = area.map { "\"\($0)\"" } ?? "null"
    let areas = area == "null" ? "[]" : "[\(area)]"
    let percent = lastPercent.map { ",\"lastPercent\":\($0)" } ?? ""
    let sections = sections.map { ",\"sections\":\($0)" } ?? ""
    let written = written.map { "\"\($0)\"" }.joined(separator: ",")

    return """
      {"area":\(area),"areas":\(areas),"covers":null,"day":\(day.map(String.init) ?? "null"),\
      "estimatedMinutes":\(minutes),"kind":"\(kind)","leftOut":[],"minutes":\(minutes),\
      "objectiveOnly":\(kind != "written"),"questions":\(questions),"written":[\(written)]\
      \(percent)\(sections)}
      """
  }

  private static func section(_ kind: String, _ name: String, minutes: Int, questions: Int?)
    -> String
  {
    """
    {"kind":"\(kind)","minutes":\(minutes),"name":"\(name)",\
    "questions":\(questions.map(String.init) ?? "null"),"session":null}
    """
  }

  private static func view(_ options: [String], lastMock: String = "null") -> String {
    """
    {"access":"open","areaColors":{},"examDocument":"notice","examName":"CGU 2026",\
    "goalId":"\(PageServer.goalID)","lastMock":\(lastMock),"options":[\(options.joined(separator: ","))],\
    "requested":null,"running":null,"sizeSource":{"formats":null,"material":false,\
    "pastEdition":null,"questions":"notice","subjects":null,"time":"notice"}}
    """
  }

  /// An exam of an objective and a written test, and nine subjects: some sat, some not.
  static let tests: String = {
    let objective = section(
      "objective", "Objective tests (P1, P2 and P3)", minutes: 240, questions: 120)
    let written = section("written", "Written test (P4)", minutes: 180, questions: nil)
    let subjects: [(String, Int?)] = [
      ("Political Science", 70), ("Brazilian Society", 50), ("Public Ethics", 40),
      ("Public Administration", nil), ("Governance and Risk Management", 75),
      ("Transparency and Ombudsman", nil), ("Public Law", 88), ("Evidence and AI", nil),
      ("Government Auditing", 63),
    ]
    let lastMock = """
      {"blockId":"01a18235-e60e-7dbb-a938-b0ae54987c60","correct":4,"examQuestions":null,\
      "finishedAt":"2026-12-15T12:00:00.000Z","measure":40,"number":2,"purpose":"practice",\
      "scoring":"raw","shape":{"area":"Public Ethics","day":null,"kind":"area"},"total":10}
      """

    return view(
      [
        option(
          "objective", minutes: 240, questions: 120, lastPercent: 56, sections: "[\(objective)]"),
        option("written", minutes: 180, questions: 0, sections: "[\(written)]"),
        option(
          "full", minutes: 420, questions: 120, sections: "[\(objective),\(written)]",
          written: ["Written test (P4)"]),
      ]
        + subjects.map { name, percent in
          option("area", area: name, minutes: 18, questions: 10, lastPercent: percent)
        },
      lastMock: lastMock)
  }()

  /// An exam held over two days, each with its objective and written test.
  static let days: String = view([
    option(
      "full", day: 1, minutes: 300, questions: 90, lastPercent: 62,
      written: ["Essay"]),
    option("full", day: 2, minutes: 300, questions: 90),
    option(
      "objective", day: 1, minutes: 240, questions: 90, lastPercent: 58,
      sections: "[\(section("objective", "Languages and Humanities", minutes: 240, questions: 90))]"
    ),
    option(
      "written", day: 1, minutes: 60, questions: 0,
      sections: "[\(section("written", "Essay", minutes: 60, questions: nil))]"),
    option("area", area: "Mathematics", minutes: 30, questions: 15, lastPercent: 33),
    option("area", area: "Languages", minutes: 30, questions: 15),
  ])
}
