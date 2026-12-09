import SwiftUI
import XCTest

@testable import Zoonk

/// PR comment 34: a finished plan's claim waiting for its answer belongs to the suggestion's
/// opening, so closing it drops what the claim would open.
@MainActor
final class PlanSlotOpeningTests: XCTestCase {
  /// PR comment 34: "Get your certificate" in the finished plan's sheet, the sheet closed before the
  /// claim answers. Nothing opens then, nor when another of the Plan's sheets closes later.
  func testClosingTheSheetDropsAClaimStillWaiting() async throws {
    let claims = HeldClaims()
    let router = AppRouter()
    let dependencies = AppDependencies.hosted()
    let certificates = CertificatesStore(api: claims, cache: dependencies.cache)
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
      showClaim: { _ in router.present(.account(.certificates)) })
    try await readsWhatVoiceOverReads()
    let window = try show(
      ClaimOpening(context: context)
        .environment(PlanStore(api: try await finishedPlan(), cache: dependencies.cache))
        .appDependencies(dependencies)
        .environment(router)
        .zoonkStyles())
    window.frame = CGRect(x: 0, y: 0, width: 420, height: 912)

    try await activate(String(localized: "View", table: "Plan"), in: window)
    try await activate(Self.claim, in: window)
    try await claims.waitUntilAsked()
    weak let consumer = context.slotCheck(.finished, request: .claim)
    XCTAssertTrue(consumer?.isWorking == true)
    try await closeRequestSheet(in: window)
    XCTAssertNotNil(consumer, "The pending consumer still owns its check after the sheet closes")
    await claims.answer()
    // The opening drops the check on close; only its running consumer retains it afterward.
    try await waitForTestCondition("The closed opening's claim consumer did not finish") {
      consumer == nil
    }
    XCTAssertNil(router.sheet, "Nothing opens once its sheet closed")

    try await activate(String(localized: "View", table: "Plan"), in: window)
    try await closeRequestSheet(in: window)
    XCTAssertNil(router.sheet, "Nor when a later sheet closes")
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

/// Keeps the real sheet modifier across openings while exposing the opening owner to the test.
private struct ClaimOpening: View {
  let context: PlanContext
  @State private var sheet: PlanSheet?
  @State private var answer: PlanSlotAnswer?

  var body: some View {
    Button {
      sheet = .suggestion(.finished)
    } label: {
      Text("View", tableName: "Plan")
    }
    .planSheets($sheet, context: context, slotAnswer: $answer)
    .onChange(of: sheet) { old, new in
      if old?.isSuggestion == true && new?.isSuggestion != true {
        context.slotChecks.leave()
      }
    }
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
  func upNext(token: String) async throws -> [CertificateUpNext] { [] }
}
