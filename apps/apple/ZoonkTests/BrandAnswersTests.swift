import XCTest

@testable import Zoonk

/// What a company's screens do with an answer the API added after this version came out: only the
/// ones this version knows ask for something, and any other says it didn't work.
@MainActor
final class BrandAnswersTests: XCTestCase {
  func testOnlyTheRefusalsThisVersionKnowsAskThePersonForSomething() async throws {
    let known: [(Int, String, BrandPlanStart)] = [
      (402, "PLUS_REQUIRED", .subscriptionNeeded), (409, "CONSENT_NEEDED", .consentNeeded),
      (409, "OPENING_CLOSED", .jobClosed),
    ]

    for (status, code, start) in known {
      let answer = try await prepare(refused: status, code)
      XCTAssertEqual(answer, start)
    }

    for status in [402, 409] {
      await assertUnavailable { try await self.prepare(refused: status, "NEW_REFUSAL") }
      await assertUnavailable { try await self.follow(refused: status, "NEW_REFUSAL") }
    }

    let follow = try await follow(refused: 409, "AGREEMENT_NEEDED")
    XCTAssertEqual(follow, .agreementNeeded)
  }

  func testACourseTheCompanyTookAwayIsNotAFailedPlan() async throws {
    let gone = try await startCourse(refused: 404, "NOT_FOUND")
    XCTAssertEqual(gone, .courseGone)

    let asked = try await startCourse(refused: 409, "CONSENT_NEEDED")
    XCTAssertEqual(asked, .consentNeeded)
  }

  func testAnAgreementThisVersionCantGiveSaysTheFollowDidntSaveInsteadOfAskingAgain() async throws {
    let store = BrandsStore(
      api: BrandsAPI(clients: refusing(409, "AGREEMENT_NEEDED")), language: "en",
      cache: AppCache(session: .preview(account: .planTestAccount)))
    let visit = FollowVisit()

    visit.press("bikes", in: store)
    try await waitForTestCondition { visit.asking == "bikes" }
    XCTAssertFalse(visit.failed)

    visit.asking = nil
    visit.agree("bikes", in: store)
    try await waitForTestCondition { visit.failed }
    XCTAssertNil(visit.asking)
  }

  private func prepare(refused status: Int, _ code: String) async throws -> BrandPlanStart {
    try await BrandRequestsAPI(clients: refusing(status, code)).prepare(
      for: "mechanic", at: "bikes", agreed: false, token: "t")
  }

  private func startCourse(refused status: Int, _ code: String) async throws -> BrandPlanStart {
    try await BrandRequestsAPI(clients: refusing(status, code)).startCourse(
      "chain", at: "bikes", agreed: false, token: "t")
  }

  private func follow(refused status: Int, _ code: String) async throws -> FollowAnswer {
    try await BrandsAPI(clients: refusing(status, code)).setFollow(
      token: "t", brandID: "bikes", agreed: false)
  }

  private func refusing(_ status: Int, _ code: String) -> APIClientFactory {
    APIClientFactory(
      baseURL: URL(string: "https://api.zoonk.test")!,
      transport: ContractServer(
        json: Data(#"{"error":{"code":"\#(code)","message":"No"}}"#.utf8), status: status))
  }

  private func assertUnavailable(_ write: () async throws -> some Any) async {
    do {
      XCTFail("Expected a failure, got \(try await write())")
    } catch {
      XCTAssertEqual(error as? APIError, .unavailable)
    }
  }
}
