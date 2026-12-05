import HTTPTypes
import OpenAPIRuntime
import XCTest

@testable import Zoonk

final class AccountAPITests: XCTestCase {
  func testDisposableEmailRejectionRemainsDistinctWhenRequestingCode() async {
    let api = AccountAPI(
      clients: APIClientFactory(
        baseURL: URL(string: "https://api.zoonk.test")!,
        transport: EmailPolicyTransport(code: "DISPOSABLE_EMAIL_NOT_ALLOWED")))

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
    let api = AccountAPI(
      clients: APIClientFactory(
        baseURL: URL(string: "https://api.zoonk.test")!,
        transport: EmailPolicyTransport(code: "VALIDATION_ERROR")))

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
    let api = AccountAPI(
      clients: APIClientFactory(
        baseURL: URL(string: "https://api.zoonk.test")!,
        transport: InvalidAppleSubscriptionTransport()))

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

  func testCancelledURLRequestIsPreservedAsCancellation() async {
    let api = AccountAPI(
      clients: APIClientFactory(
        baseURL: URL(string: "https://api.zoonk.test")!,
        transport: CancelledURLTransport()))

    do {
      _ = try await api.getCurrentAccount(token: "test-session")
      XCTFail("Expected cancellation")
    } catch is CancellationError {
      return
    } catch {
      XCTFail("Unexpected error: \(error)")
    }
  }
}

private struct EmailPolicyTransport: ClientTransport {
  let code: String

  func send(
    _ request: HTTPRequest,
    body: HTTPBody?,
    baseURL: URL,
    operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    var headerFields = HTTPFields()
    headerFields[.contentType] = "application/json"

    return (
      HTTPResponse(status: .badRequest, headerFields: headerFields),
      HTTPBody(#"{"error":{"code":"\#(code)","message":"Email cannot be used"}}"#)
    )
  }
}

private struct InvalidAppleSubscriptionTransport: ClientTransport {
  func send(
    _ request: HTTPRequest,
    body: HTTPBody?,
    baseURL: URL,
    operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    var headerFields = HTTPFields()
    headerFields[.contentType] = "application/json"

    return (
      HTTPResponse(status: .badRequest, headerFields: headerFields),
      HTTPBody(
        #"{"error":{"code":"APPLE_TRANSACTION_INVALID","message":"The App Store transaction could not be verified"}}"#
      )
    )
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
