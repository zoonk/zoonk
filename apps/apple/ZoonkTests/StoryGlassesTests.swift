import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class StoryGlassesTests: XCTestCase {
  func testAFailedGlassesSaveStaysOnTheBeatAndCanBeRetried() async throws {
    try await readsWhatVoiceOverReads()
    let transport = ProfileUpdateTransport(failsFirstWrite: true)
    let dependencies = AppDependencies.hosted(transport: transport)
    let learner = LearnerSummaryStore(
      api: OneGoalSummary(kind: .learn), cache: dependencies.cache)
    await learner.summary.load()
    var completed = 0
    let milestone = StoryBeat.MilestoneBeat(
      id: "reward", key: "star", milestoneId: "glasses", milestoneKind: "glasses",
      shownAt: "2026-12-03")
    let window = try show(
      NavigationStack {
        Story(
          beats: [.milestone(milestone)], live: true, soundsOverride: false,
          onDone: { completed += 1 })
      }
      .environment(AppRouter())
      .environment(learner)
      .appDependencies(dependencies)
      .zoonkStyles())

    try await activate("Wear them", in: window)
    try await waitForTestCondition {
      completed != 0 || self.spoken(in: window).contains("That didn't save. Try again.")
    }
    guard completed == 0 else {
      return XCTFail("A failed save advanced the story")
    }
    XCTAssertTrue(spoken(in: window).contains("Not now"))

    try await activate("Wear them", in: window)
    try await waitForTestCondition { completed > 0 }
    XCTAssertEqual(completed, 1)
    XCTAssertEqual(transport.sentBodies.value.count, 2)
  }

  func testGoingBackToWornGlassesShowsThemOnWithNoChoiceAgain() async throws {
    try await readsWhatVoiceOverReads()
    let dependencies = AppDependencies.hosted(transport: ProfileUpdateTransport())
    let learner = LearnerSummaryStore(
      api: OneGoalSummary(kind: .learn), cache: dependencies.cache)
    await learner.summary.load()
    let milestone = StoryBeat.MilestoneBeat(
      id: "reward", key: "star", milestoneId: "glasses", milestoneKind: "glasses",
      shownAt: "2026-12-03")
    let level = StoryBeat.Level(id: "level", brainPower: 120, color: "yellow", level: 2)
    let window = try show(
      NavigationStack {
        Story(beats: [.milestone(milestone), .level(level)], live: true, soundsOverride: false)
      }
      .environment(AppRouter())
      .environment(learner)
      .appDependencies(dependencies)
      .zoonkStyles())

    try await activate("Wear them", in: window)
    try await waitForTestCondition("Wearing them didn't move on: \(spoken(in: window))") {
      !self.spoken(in: window).contains("Wear them")
    }

    try await activate("Back", in: window)
    try await waitForTestCondition("Back didn't show the glasses worn: \(spoken(in: window))") {
      self.spoken(in: window).contains("Wearing them")
    }
    XCTAssertFalse(spoken(in: window).contains("Not now"))
    XCTAssertFalse(spoken(in: window).contains("Wear them"))
    XCTAssertTrue(spoken(in: window).contains("Continue"))
  }
}
