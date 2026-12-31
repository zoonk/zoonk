import Foundation
import Synchronization
import Testing
import XCTest

@testable import ZoonkCore

typealias LessonPlayerState = LessonPlayerEngine<String>

let testEnglishLocale = Locale(identifier: "en_US")

func repoRootURL() -> URL {
  URL(filePath: #filePath).appending(path: "../../../../../../../").standardizedFileURL
}

func ownDefaults() -> UserDefaults { MemoryDefaults() }

private final class MemoryDefaults: UserDefaults {
  private var values: [String: Any] = [:]

  override func object(forKey key: String) -> Any? { values[key] }
  override func set(_ value: Any?, forKey key: String) { values[key] = value }
  override func removeObject(forKey key: String) { values[key] = nil }
}

private struct CoreWaitTimeout: Error {}

/// Gives up after `turns` looks, a millisecond or more apart, and not at a time: when something else
/// keeps the main actor busy, neither this nor what it waits for gets to run.
@MainActor
@discardableResult
func waitForTestCondition(
  _ message: @autoclosure () -> String = "Expected condition did not arrive",
  turns: Int = 10_000,
  file: StaticString = #filePath, line: UInt = #line,
  _ condition: @MainActor () async throws -> Bool
) async throws -> Bool {
  var turn = 0
  while try await !condition() {
    guard turn < turns else {
      // `XCTFail` only warns in a Swift Testing test, which then passes if its caller drops the error.
      if Test.current == nil {
        XCTFail(message(), file: file, line: line)
      } else {
        Issue.record("\(message()) at \(file):\(line)")
      }
      throw CoreWaitTimeout()
    }
    turn += 1
    if turn <= 8 {
      await Task.yield()
    } else {
      try await Task.sleep(for: .milliseconds(1))
    }
  }
  return true
}

final class TestContinuation<Value: Sendable>: Sendable {
  private let stored = Mutex<Result<Value, any Error>?>(nil)

  nonisolated var result: Result<Value, any Error>? { stored.withLock { $0 } }

  nonisolated func resume(returning value: Value) { resume(with: .success(value)) }
  nonisolated func resume(throwing error: any Error) { resume(with: .failure(error)) }

  nonisolated func resume(with result: Result<Value, any Error>) {
    stored.withLock { stored in
      guard case nil = stored else { preconditionFailure("Fixture resumed twice") }
      stored = result
    }
  }
}

/// Holds test work until `open()`, and fails the test instead of hanging when it never opens.
@MainActor
final class TestGate {
  private var isOpen = false

  func open() { isOpen = true }

  /// Waits even when the task waiting is canceled, as work already sent keeps going.
  func wait(file: StaticString = #filePath, line: UInt = #line) async {
    let opened = Task { @MainActor in
      try await waitForTestCondition("The gate was never opened", file: file, line: line) {
        self.isOpen
      }
    }
    _ = try? await opened.value
  }
}

extension TestContinuation where Value == Void {
  nonisolated func resume() { resume(returning: ()) }
}

// copied-on-purpose: ZoonkTests is the app's target, and neither test target can import the other.
func withTestContinuation<Value: Sendable>(
  isolation: isolated (any Actor)? = #isolation,
  file: StaticString = #filePath, line: UInt = #line,
  _ register: (TestContinuation<Value>) -> Void
) async throws -> Value {
  let continuation = TestContinuation<Value>()
  register(continuation)
  // Held responses model a sent request that still answers after its caller is canceled. A hold
  // spans several of the test's steps, each with its own wait, so it only guards against a hang.
  let response = Task { @MainActor in
    try await waitForTestCondition(
      "Fixture continuation was never resumed", turns: 60_000, file: file, line: line
    ) { continuation.result != nil }
  }
  _ = try await response.value
  return try XCTUnwrap(continuation.result, file: file, line: line).get()
}

func withTestVoidContinuation(
  isolation: isolated (any Actor)? = #isolation,
  file: StaticString = #filePath, line: UInt = #line,
  _ register: (TestContinuation<Void>) -> Void
) async {
  _ = try? await withTestContinuation(isolation: isolation, file: file, line: line, register)
}

private struct UnimplementedAccountAPI: AccountAPIClient {}

@MainActor
extension AccountAPIClient {
  func deleteAccount(
    token: String, appleCredentials: AppleSignInCredentials?,
    emailCredentials: EmailReauthenticationCredentials?
  ) async throws -> AccountDeletionResponse { throw AccountAPIError.invalidResponse }
  func getCurrentAccount(token: String) async throws -> CurrentAccount {
    throw AccountAPIError.invalidResponse
  }
  func sendEmailCode(email: String) async throws { throw AccountAPIError.invalidResponse }
  func signInWithApple(_ credentials: AppleSignInCredentials, guestToken: String?) async throws
    -> String
  { throw AccountAPIError.invalidResponse }
  func signInWithEmailCode(email: String, code: String, guestToken: String?) async throws -> String
  { throw AccountAPIError.invalidResponse }
  func signInAsGuest() async throws -> String { throw AccountAPIError.invalidResponse }
  func signInWithGoogle(idToken: String, guestToken: String?) async throws -> String {
    throw AccountAPIError.invalidResponse
  }
  func signInWithPasskey(_ responseJson: String, attemptToken: String, guestToken: String?)
    async throws -> String
  { throw AccountAPIError.invalidResponse }
  func signOut(token: String) async throws {}
  func startPasskeySignIn() async throws -> PasskeyAttempt { throw AccountAPIError.invalidResponse }
  func synchronizeAppleSubscription(token: String, signedTransaction: String) async throws
    -> AppleSubscriptionSynchronization
  { throw AccountAPIError.invalidResponse }
  func updateProfile(token: String, name: String?, username: String?) async throws -> CurrentAccount
  { throw AccountAPIError.invalidResponse }
  func getUsernameSuggestion(token: String) async throws -> String? { nil }
  func isUsernameAvailable(_ username: String) async throws -> Bool { false }
}

@MainActor
struct StubGoogleAuthentication: GoogleAuthenticating {
  let isAvailable = false
  func handle(_ url: URL) {}
  func signOut() {}
}

extension CurrentAccount {
  static let testFixture = CurrentAccount(
    account: AccountAccess(
      deletion: AccountDeletionRequirements(hasAppleAccount: false), subscription: nil),
    user: AccountUser(
      email: "learner@zoonk.test", id: "test-user", image: nil, name: "Learner",
      username: "learner"))
}

extension SessionStore {
  static func preview(account: CurrentAccount? = nil) -> SessionStore {
    SessionStore.restored(
      account: account,
      api: UnimplementedAccountAPI(),
      googleAuthentication: StubGoogleAuthentication())
  }
}

extension LessonGrading {
  static func grade(
    _ answer: LessonAnswer,
    step: LessonStep,
    gradeActivity: ((ActivityStepContent, ActivityAnswer) -> Bool)? = nil
  ) -> LocalGrade? {
    grade(answer, step: step, locale: testEnglishLocale, gradeActivity: gradeActivity)
  }
}
