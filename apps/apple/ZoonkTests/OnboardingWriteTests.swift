import XCTest

@testable import Zoonk

@MainActor
final class OnboardingWriteTests: XCTestCase {

  func testARefusalIsThrownAsItsReasonAndKeepsTheSession() async {
    let session = SessionStore.preview(account: .planTestAccount)
    let cache = AppCache(session: session)
    let limit = OnboardingLimit(period: "total", resource: "activeGoals", tier: "free")

    do {
      _ = try await cache.onboardingWrite { _ -> Int in throw OnboardingError.goalLimit(limit) }
      XCTFail("A refusal is thrown")
    } catch {
      XCTAssertEqual(error as? OnboardingError, .goalLimit(limit))
    }

    XCTAssertNotNil(session.account, "A refusal isn't a sign-out")
  }

  func testUnauthorizedSignsThatSessionOutAndShowsNothing() async {
    let session = SessionStore.preview(account: .planTestAccount)
    let cache = AppCache(session: session)

    do {
      _ = try await cache.onboardingWrite { _ -> Int in throw APIError.unauthorized }
      XCTFail("An unauthorized write is thrown")
    } catch {
      XCTAssertTrue(error is CancellationError, "Screens show nothing for it")
    }

    XCTAssertNil(session.account)
  }
}
