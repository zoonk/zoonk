import HTTPTypes
import OpenAPIRuntime
import XCTest

@testable import Zoonk

final class AccountAPITests: XCTestCase {
  func testUnusableEmailCodesDoNotAskForAnotherAttempt() async {
    for (reason, expected) in [
      ("EMAIL_SIGN_IN_CODE_EXPIRED", AccountAPIError.expiredCode),
      ("EMAIL_SIGN_IN_CODE_LOCKED", .lockedCode),
      ("EMAIL_SIGN_IN_CODE_INVALID", .invalidCode),
    ] {
      let api = refusing(reason)
      do {
        _ = try await api.signInWithEmailCode(
          email: "ana@zoonk.test", code: "123456", guestToken: nil)
        XCTFail("Expected the code to be refused")
      } catch let error as AccountAPIError {
        XCTAssertEqual(error, expected)
      } catch {
        XCTFail("Unexpected error: \(error)")
      }
    }
  }

  func testDisposableEmailRejectionRemainsDistinctWhenRequestingCode() async {
    let api = refusing("DISPOSABLE_EMAIL_NOT_ALLOWED")

    do {
      try await api.sendEmailCode(email: "learner@mailinator.com")
      XCTFail("Expected a temporary inbox to be rejected")
    } catch let error as AccountAPIError {
      XCTAssertEqual(error, .disposableEmail)
    } catch {
      XCTFail("Unexpected error: \(error)")
    }
  }

  func testMalformedEmailStillOffersEmailValidationRecovery() async {
    let api = refusing("VALIDATION_ERROR")

    do {
      try await api.sendEmailCode(email: "invalid-email")
      XCTFail("Expected an invalid email to be rejected")
    } catch let error as AccountAPIError {
      XCTAssertEqual(error, .invalidEmail)
    } catch {
      XCTFail("Unexpected error: \(error)")
    }
  }

  func testInvalidAppleSubscriptionResponseRemainsDistinct() async {
    let api = refusing("APPLE_TRANSACTION_INVALID")

    do {
      _ = try await api.synchronizeAppleSubscription(
        token: "test-session",
        signedTransaction: "invalid-transaction")
      XCTFail("Expected the invalid transaction response to throw")
    } catch let error as AccountAPIError {
      XCTAssertEqual(error, .invalidAppStorePurchase)
    } catch {
      XCTFail("Unexpected error: \(error)")
    }
  }

  func testPublicNameRefusalAsksForAnotherNameInsteadOfAnotherUsername() async {
    let api = refusing("UNPROCESSABLE_ENTITY", status: 422)
    do {
      _ = try await api.updateProfile(token: "test-session", name: "Alex", username: "alex")
      XCTFail("Expected the name to be refused")
    } catch let failure as AccountAPIError {
      XCTAssertEqual(failure, .nameRefused)
    } catch {
      XCTFail("Unexpected error: \(error)")
    }
  }

  func testCancelledURLRequestIsPreservedAsCancellation() async {
    let api = AccountAPI(clients: .test(CancelledURLTransport()))

    do {
      _ = try await api.getCurrentAccount(token: "test-session")
      XCTFail("Expected cancellation")
    } catch is CancellationError {
      return
    } catch {
      XCTFail("Unexpected error: \(error)")
    }
  }

  private func refusing(_ code: String, status: Int = 400) -> AccountAPI {
    AccountAPI(
      clients: .test(
        ContractServer(
          json: Data(#"{"error":{"code":"\#(code)","message":"No"}}"#.utf8), status: status)))
  }
}

private struct CancelledURLTransport: ClientTransport {
  func send(
    _ request: HTTPRequest,
    body: HTTPBody?,
    baseURL: URL,
    operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    throw URLError(.cancelled)
  }
}
