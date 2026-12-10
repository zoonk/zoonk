import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class StoryReminderTests: XCTestCase {
  func testDecliningTheReminderMovesOnAndIsNotAskedAgain() async throws {
    try await readsWhatVoiceOverReads()
    let dependencies = AppDependencies.hosted()
    let week = StoryBeat.Week(
      id: "week",
      days: (7...13).map {
        StudiedWeek.Day(date: String(format: "2026-12-%02d", $0), studied: $0 == 9)
      },
      reminder: StoryBeat.Week.Reminder(time: "19:30", timeZone: TimeZone.current.identifier),
      today: "2026-12-09")
    let energy = StoryBeat.Energy(id: "energy", reached: 60)
    let window = try show(
      NavigationStack {
        Story(beats: [.week(week), .energy(energy)], live: true, soundsOverride: false)
      }
      .environment(AppRouter())
      .appDependencies(dependencies)
      .zoonkStyles())

    try await activate("Not now", in: window)
    try await waitForTestCondition { self.spoken(in: window).contains("Energy") }
    try await activate("Back", in: window)
    try await waitForTestCondition { self.spoken(in: window).contains("1 day this week") }
    XCTAssertFalse(spoken(in: window).contains("Remind me"))
  }
}
