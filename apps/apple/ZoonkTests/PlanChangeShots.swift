import SwiftUI
import XCTest

@testable import Zoonk

/// Review pictures of changing practice, the daily review and mock exams, written only on demand:
/// `TEST_RUNNER_ZOONK_SHOTS=<folder> make -C apps/apple test ONLY_TESTING=ZoonkTests/PlanChangeShots`.
/// The buddy's card, a mock the learner dated and a stage's mistakes on Today and in Up next, and
/// Adjust plan's rows.
@MainActor
final class PlanChangeShots: XCTestCase {
  func testWritesPictures() async throws {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write them")
    }

    let folder = URL(fileURLWithPath: path)

    for (name, turn) in [
      ("card-practice-and-mocks", try Self.turn([Self.practiceOff, Self.mocks])),
      ("card-mocks", try Self.turn([Self.oneDayMock])),
      ("card-practice-until", try Self.turn([Self.practiceOffUntil])),
      ("card-remove-mock", try Self.turn([Self.removedMock], question: "No mock on Friday.")),
      (
        "card-move-mock",
        try Self.turn([Self.removedMock, Self.movedMock], question: Self.moveQuestion)
      ),
      (
        "card-move-mock-applied",
        try Self.turn(
          [Self.removedMock, Self.movedMock], status: "applied", question: Self.moveQuestion)
      ),
      ("card-applied", try Self.turn([Self.practiceOff, Self.mocks], status: "applied")),
      ("card-with-offer", try Self.turn([Self.practiceOff], offer: true)),
    ] {
      try await shoot(name, in: folder) { dependencies in
        ScrollView {
          TutorTurnView(
            turn: turn,
            conversation: dependencies.tutorStore.conversation(
              .plan(goalId: PageServer.goalID, conversationId: "conversation")),
            decisions: TutorPlanDecisions(), buddyName: "Zu", isPage: true, showsTopic: false
          )
          .environment(\.tutorPrimaryAction, turn.offerAction)
          .padding()
        }
      }
    }

    for name in [
      "dated-mock", "dated-mock-preparing", "dated-mock-finished", "mistakes-next",
      "mistakes-under-way",
    ] {
      var day = try StudyFixtures.today("mid-block")
      day.next = try StudyFixtures.next(name)
      try await shoot("today-\(name)", in: folder) { _ in
        NavigationStack { TodayGoalView(view: day).pageGoalSwitch() }
      }
    }

    var mistakesPreparing = try StudyFixtures.today("mid-block")
    mistakesPreparing.next = .preparing(
      writing: false, stage: try StudyFixtures.study("mistakes-next").stage,
      mistakes: try StudyFixtures.study("mistakes-next").mistakes)
    try await shoot("today-mistakes-preparing", in: folder) { _ in
      NavigationStack { TodayGoalView(view: mistakesPreparing).pageGoalSwitch() }
    }

    var practiceOff = try StudyFixtures.today("mid-block")
    practiceOff.next = .study(try Self.withoutPractice(StudyFixtures.study("first-block")))
    try await shoot("today-practice-off", in: folder) { _ in
      NavigationStack { TodayGoalView(view: practiceOff).pageGoalSwitch() }
    }

    for name in ["dated-mock", "dated-mock-preparing", "dated-mock-finished", "mistakes-next"] {
      let next = try XCTUnwrap(try StudyFixtures.next(name).open)
      try await shoot("up-next-\(name)", in: folder) { _ in
        NavigationStack { UpNextScreen(goalID: PageServer.goalID, read: next) }
      }
    }

    for (kind, steering) in [(LearnerGoal.Kind.exam, true), (.learn, false)] {
      let plan = try goalPlanFixture(mockCadence: steering ? "usual" : nil)
      let goal = LearnerGoal(
        id: PageServer.goalID, kind: kind, language: "en", status: .active, targetDate: nil,
        displayName: "ENEM", title: "ENEM")
      try await shoot("adjust-plan-\(kind)", in: folder) { dependencies in
        AdjustPlanSheet(goal: goal, plan: plan, section: .top, store: dependencies.planStore) {}
      }
    }
  }

  private func shoot(
    _ name: String, in folder: URL, @ViewBuilder _ view: (AppDependencies) -> some View
  ) async throws {
    let dependencies = AppDependencies.hosted()

    for dark in [false, true] {
      let window = try show(
        view(dependencies)
          .appDependencies(dependencies)
          .environment(AppRouter())
          .zoonkStyles())
      window.overrideUserInterfaceStyle = dark ? .dark : .light
      try await waitForLayout(in: window)
      try await Task.sleep(for: .seconds(1))
      let shot = dark ? "\(name)-dark" : name
      try writeRender(scenario: shot, named: shot, in: folder)
      window.isHidden = true
    }
  }

  /// Core leaves the block's practice out while the learner has practice off.
  private static func withoutPractice(_ next: StudyNext) -> StudyNext {
    StudyNext(
      block: StudyBlock(
        stops: next.block.stops.filter { $0.kind != .practice }, subject: next.block.subject,
        title: next.block.title),
      datedMock: nil, exam: next.exam, following: next.following, nextKey: next.nextKey,
      returning: nil, review: nil, stage: next.stage)
  }

  private static let practiceOff = #"{"amount": "off", "kind": "setPractice", "until": null}"#
  private static let practiceOffUntil =
    #"{"amount": "off", "kind": "setPractice", "until": "2026-12-18"}"#
  private static let mocks = """
    {"kind": "addMockTurns",
      "turns": [{"day": 1, "from": "2026-12-17"}, {"day": 2, "from": "2026-12-18"}]}
    """
  private static let oneDayMock = """
    {"kind": "addMockTurns", "turns": [{"day": null, "from": "2026-12-17"}]}
    """

  private static let removedMock = #"{"froms": ["2026-12-18"], "kind": "removeMockTurns"}"#
  private static let movedMock = """
    {"kind": "addMockTurns", "turns": [{"day": null, "from": "2026-12-19"}]}
    """

  private static let moveQuestion = "Move my Friday mock to Saturday."

  private static func turn(
    _ operations: [String], status: String = "proposed", offer: Bool = false,
    question: String =
      "Take the practice out of my plan, then a full mock Thursday and Friday."
  ) throws -> TutorTurn {
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .iso8601
    let change = try decoder.decode(
      Components.Schemas.PlanChange.self,
      from: Data(
        """
        {"canApply": true, "canUndo": \(status == "applied"), "createdAt": "2026-12-16T12:00:00Z",
          "effect": null, "examDocument": "notice", "id": "change", "kind": "edited",
          "lessonsKnown": 0, "officialDate": null,
          "operations": [\(operations.joined(separator: ","))],
          "quote": "quote", "reason": null, "source": "planEdit", "status": "\(status)"}
        """.utf8))
    return TutorTurn(
      id: "turn",
      question: question,
      answer: "Here’s the change. Confirm it below.", status: .completed, createdAt: .now,
      about: .plan, planChange: change,
      toolOffer: offer
        ? try decoder.decode(
          Components.Schemas.TutorToolOffer.self, from: Data(#"{"kind": "stats"}"#.utf8)) : nil)
  }
}
