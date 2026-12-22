import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

/// Review pictures of the sheet behind Today's week, written only on demand:
/// `TEST_RUNNER_ZOONK_SHOTS=<folder> make -C apps/apple test ONLY_TESTING=ZoonkTests/TodayWeekShots`.
/// Five days studied, one without study and today begun with nothing finished.
@MainActor
final class TodayWeekShots: XCTestCase {
  func testWritesPictures() async throws {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write them")
    }

    let seconds = [1440, 720, 0, 1620, 1260, 1180, 300]
    let week = StudiedWeek(
      days: seconds.enumerated().map { index, seconds in
        StudiedWeek.Day(
          date: "2026-12-\(14 + index)", studied: seconds > 300, seconds: seconds)
      }, today: "2026-12-20")

    for (name, scheme, size) in [
      ("week", ColorScheme.light, DynamicTypeSize.large), ("week-dark", .dark, .large),
      ("week-ax3", .light, .accessibility3),
    ] {
      let window = try show(
        DetailsSheet(title: Text(week.title)) {
          TodayWeekSheet(goalID: PageServer.goalID, week: week) {}
        }
        .appDependencies(AppDependencies.hosted(transport: WeeklyRecapTransport()))
        .environment(AppRouter())
        .zoonkStyles()
        .dynamicTypeSize(size)
        .preferredColorScheme(scheme))
      window.overrideUserInterfaceStyle = scheme == .dark ? .dark : .light
      try await waitForLayout(in: window)
      try await Task.sleep(for: .seconds(1))
      try writeRender(scenario: name, named: name, in: URL(fileURLWithPath: path))
      window.isHidden = true
    }
  }
}

private struct WeeklyRecapTransport: ClientTransport {
  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    guard operationID == "getCurrentUserWeeklyRecap" else { throw APIError.network }
    var headerFields = HTTPFields()
    headerFields[.contentType] = "application/json"
    let fixture = testSourceURL().deletingLastPathComponent().appendingPathComponent(
      "../../android/core/data/src/testFixtures/resources/fixtures/weekly-recap.json")
    return (
      HTTPResponse(status: .ok, headerFields: headerFields), HTTPBody(try Data(contentsOf: fixture))
    )
  }
}
