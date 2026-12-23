import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class PlanSlotOpeningTests: XCTestCase {
  /// "Get your certificate" on a finished plan, the Plan left before the claim answers: nothing
  /// opens over what the learner moved on to.
  func testLeavingThePlanDropsAClaimStillWaiting() async throws {
    let claims = HeldClaims()
    let router = AppRouter()
    let pages = Pages()
    let dependencies = AppDependencies.hosted()
    let cache = dependencies.cache
    let learner = LearnerSummaryStore(api: OneGoalSummary(kind: .learn), cache: cache)
    await learner.summary.refresh()
    try await readsWhatVoiceOverReads()
    let window = try show(
      PlanOrElsewhere(pages: pages)
        .environment(learner)
        .environment(PlanStore(api: try await finishedPlan(), cache: cache))
        .environment(CertificatesStore(api: claims, cache: cache))
        .environment(router)
        .appDependencies(dependencies)
        .zoonkStyles())

    try await activate(Self.claim, in: window)
    try await claims.waitUntilAsked()
    pages.showsPlan = false
    try await waitForTestCondition("The other page did not appear") {
      spoken(in: window) == ["Elsewhere"]
    }
    await claims.answer()
    try await waitForTestCondition("The claim did not answer") { await claims.hasAnswered }
    // The dropped claim's answer has no sign of its own to wait for.
    try await Task.sleep(for: .milliseconds(300))
    XCTAssertNil(router.sheet)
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

@MainActor
@Observable
private final class Pages {
  var showsPlan = true
}

private struct PlanOrElsewhere: View {
  let pages: Pages

  var body: some View {
    if pages.showsPlan {
      NavigationStack { PlanScreen() }
    } else {
      Text(verbatim: "Elsewhere")
    }
  }
}

/// A claim that answers when the test says, with two certificates already shown before, so the
/// Plan opens the learner's certificates.
private actor HeldClaims: CertificatesAPIClient {
  private var asked: TestContinuation<Void>?
  private(set) var hasAnswered = false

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
    hasAnswered = true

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
