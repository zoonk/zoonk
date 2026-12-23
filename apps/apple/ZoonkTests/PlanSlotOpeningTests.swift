import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class PlanSlotOpeningTests: XCTestCase {
  /// "Get your certificate" on a finished plan, the Plan left before the claim answers: nothing
  /// opens over what the learner moved on to.
  func testLeavingThePlanDropsAClaimStillWaiting() async throws {
    let claims = HeldClaims()
    var shown: [PlanClaim] = []
    let dependencies = AppDependencies.hosted()
    let certificates = CertificatesStore(api: claims, cache: dependencies.cache)
    let plans = PlanStore(api: try await finishedPlan(), cache: dependencies.cache)
    let goal = LearnerGoal(
      id: "goal", kind: .learn, language: "en", status: .active,
      targetDate: nil, displayName: "Finance", title: "Finance")
    let context = PlanContext(
      goal: goal, plan: try goalPlanFixture(state: "finished"), adjust: { _ in }, show: { _ in },
      claimCertificate: {
        // A sent claim can answer independently of the canceled opening; its landing must reject it.
        let result = await Task { await certificates.claim(goalID: goal.id) }.value
        guard case .done = result else { return nil }
        return .certificates
      },
      showClaim: { shown.append($0) })
    await plans.planEnd(goalId: goal.id).refresh()
    try await readsWhatVoiceOverReads()
    let window = try show(
      List {
        PlanSuggestionSection(context: context, answer: .constant(nil))
      }
      .environment(plans)
      .appDependencies(dependencies)
      .environment(AppRouter())
      .zoonkStyles())

    try await activate(Self.claim, in: window)
    try await claims.waitUntilAsked()
    weak let check = context.slotCheck(.finished, request: .claim)
    XCTAssertTrue(check?.isWorking == true)
    context.slotChecks.leave()
    await claims.answer()
    // Leaving drops the check; only its running claim keeps it until the answer is handled.
    try await waitForTestCondition("The claim did not finish") { check == nil }
    XCTAssertTrue(shown.isEmpty)
  }

  private static let claim = String(localized: "Get your certificate", table: "Plan")

  /// A finished plan whose certificate the learner hasn't claimed yet.
  private func finishedPlan() async throws -> PlanAPIStub {
    let api = PlanAPIStub()
    await api.setPlan(try goalPlanFixture(state: "finished"))
    await api.setPlanEnd(
      try JSONDecoder().decode(
        PlanEnd.self,
        from: Data(
          #"""
          {"certificates": {"earned": [], "unclaimed": [{"courseLevel": null}]}}
          """#.utf8)))
    return api
  }

}

/// A claim that answers when the test says, with two certificates already shown before, so the
/// Plan opens the learner's certificates.
private actor HeldClaims: CertificatesAPIClient {
  private var asked: TestContinuation<Void>?

  func waitUntilAsked(file: StaticString = #filePath, line: UInt = #line) async throws {
    try await waitForTestCondition("The fixture request never arrived", file: file, line: line) {
      await self.isHeld
    }
  }

  private var isHeld: Bool { asked != nil }

  func answer() {
    asked?.resume()
    asked = nil
  }

  func claim(token: String, goalID: String) async throws -> [ClaimedCertificate] {
    await withTestVoidContinuation { continuation in
      asked = continuation
    }

    return ["COURSE000001", "COURSE000002"].map {
      ClaimedCertificate(
        facts: CertificateFacts(
          code: $0, kind: .course, recipientName: "Ana Souza", completedOn: "2026-11-03",
          title: "Finance", courseLevel: nil, targetLanguage: nil, level: nil, topics: [],
          canDo: [], lessonsStudied: 10, lessonsTestedOut: 0, minutes: 120, locked: false),
        wasShown: true)
    }
  }

  func list(token: String) async throws -> [OwnedCertificate] { [] }
  func markShown(token: String, code: String) async throws {}
}
