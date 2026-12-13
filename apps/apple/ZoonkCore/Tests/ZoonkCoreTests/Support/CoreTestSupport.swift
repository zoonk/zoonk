import Foundation
import Synchronization
import XCTest

@testable import ZoonkCore

typealias LessonPlayerState = LessonPlayerEngine<String>

let testEnglishLocale = Locale(identifier: "en_US")

func repoRootURL(from filePath: StaticString = #filePath) -> URL {
  var url = URL(fileURLWithPath: "\(filePath)").deletingLastPathComponent()

  while url.path != "/" {
    if FileManager.default.fileExists(atPath: url.appending(path: "pnpm-workspace.yaml").path) {
      return url
    }

    url.deleteLastPathComponent()
  }

  preconditionFailure("Could not locate repository root from \(filePath)")
}

private struct CoreWaitTimeout: Error {}

@MainActor
@discardableResult
func waitForTestCondition(
  _ message: @autoclosure () -> String = "Expected condition did not arrive",
  timeout: Duration = .seconds(10),
  file: StaticString = #filePath, line: UInt = #line,
  _ condition: @MainActor () async throws -> Bool
) async throws -> Bool {
  let deadline = ContinuousClock.now + timeout
  while try await !condition() {
    guard ContinuousClock.now < deadline else {
      XCTFail(message(), file: file, line: line)
      throw CoreWaitTimeout()
    }
    try await Task.sleep(for: .milliseconds(20))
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

@MainActor
final class TestGate {
  private var isOpen = false

  func open() { isOpen = true }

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

func withTestContinuation<Value: Sendable>(
  isolation: isolated (any Actor)? = #isolation,
  file: StaticString = #filePath, line: UInt = #line,
  _ register: (TestContinuation<Value>) -> Void
) async throws -> Value {
  let continuation = TestContinuation<Value>()
  register(continuation)
  let response = Task { @MainActor in
    try await waitForTestCondition(
      "Fixture continuation was never resumed", timeout: .seconds(60), file: file, line: line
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

func withTestOptionalContinuation<Value: Sendable>(
  isolation: isolated (any Actor)? = #isolation,
  file: StaticString = #filePath, line: UInt = #line,
  _ register: (TestContinuation<Value?>) -> Void
) async -> Value? {
  try? await withTestContinuation(isolation: isolation, file: file, line: line, register)
}

private struct UnimplementedAccountAPI: AccountAPIClient {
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
  func signOut(token: String) async throws {}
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

extension SessionStore {
  static func preview(account: CurrentAccount? = nil) -> SessionStore {
    SessionStore.restored(
      account: account,
      api: UnimplementedAccountAPI(),
      googleAuthentication: StubGoogleAuthentication())
  }
}

extension ActivityNumberFormat {
  static func guess(_ value: Double, unit: String?, digits: Int? = nil) -> String {
    guess(value, unit: unit, digits: digits, locale: testEnglishLocale)
  }

  static func format(
    _ value: Double,
    unit: String? = nil,
    signed: Bool = false,
    digits: Int? = nil,
    minimumFractionDigits: Int? = nil,
    grouping: Bool = true,
    compact: Bool = false,
    rounding: FloatingPointRoundingRule = .toNearestOrEven
  ) -> String {
    format(
      value, unit: unit, signed: signed, digits: digits,
      minimumFractionDigits: minimumFractionDigits, grouping: grouping, compact: compact,
      rounding: rounding, locale: testEnglishLocale)
  }

  static func unitLeads(_ unit: String) -> Bool {
    unitLeads(unit, locale: testEnglishLocale)
  }

  static func moneySignGap(_ sign: String) -> String? {
    moneySignGap(sign, locale: testEnglishLocale)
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

extension LessonVisualValue {
  static func format(_ value: Double, unit: String? = nil, grouping: Bool = true) -> String {
    format(value, unit: unit, grouping: grouping, locale: testEnglishLocale)
  }
}

extension LessonPlotLayout {
  init(_ plot: LessonPlot, width: Double, measure: Measure) {
    self.init(plot, width: width, measure: measure, locale: testEnglishLocale)
  }

  static func scale(
    _ plot: LessonPlot, text: Double, width: Double, measure: Measure
  ) -> Double {
    scale(plot, text: text, width: width, measure: measure, locale: testEnglishLocale)
  }
}

extension FormulaModelView.ShownChange {
  func label(unit: String?) -> String {
    label(unit: unit, locale: testEnglishLocale)
  }
}

extension FormulaModelView {
  func change(in domain: ClosedRange<Double>, showsAnswer: Bool) -> Change? {
    change(in: domain, showsAnswer: showsAnswer, locale: testEnglishLocale)
  }
}
