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
  var yields = 0
  while try await !condition() {
    guard ContinuousClock.now < deadline else {
      XCTFail(message(), file: file, line: line)
      throw CoreWaitTimeout()
    }
    if yields < 8 {
      yields += 1
      await Task.yield()
    } else {
      try await Task.sleep(for: .milliseconds(1))
    }
  }
  return true
}

final class TestContinuation<Value: Sendable>: Sendable {
  private struct State {
    var result: Result<Value, any Error>?
    var waiters: [CheckedContinuation<Result<Value, any Error>?, Never>] = []
  }

  private let state = Mutex(State())

  nonisolated var result: Result<Value, any Error>? { state.withLock { $0.result } }

  nonisolated func resume(returning value: Value) { resume(with: .success(value)) }
  nonisolated func resume(throwing error: any Error) { resume(with: .failure(error)) }

  nonisolated func resume(with result: Result<Value, any Error>) {
    let waiters = state.withLock {
      state -> [CheckedContinuation<Result<Value, any Error>?, Never>] in
      guard state.result == nil else { preconditionFailure("Fixture resumed twice") }
      state.result = result
      let pending = state.waiters
      state.waiters = []
      return pending
    }
    for waiter in waiters {
      waiter.resume(returning: result)
    }
  }

  nonisolated func wait(timeout: Duration = .seconds(60)) async -> Result<Value, any Error>? {
    if let result = state.withLock({ $0.result }) {
      return result
    }

    let timeoutTask = Task {
      try? await Task.sleep(for: timeout)
      let waiters = self.state.withLock {
        state -> [CheckedContinuation<Result<Value, any Error>?, Never>] in
        guard state.result == nil else { return [] }
        let pending = state.waiters
        state.waiters = []
        return pending
      }
      for waiter in waiters {
        waiter.resume(returning: nil)
      }
    }
    defer { timeoutTask.cancel() }

    return await withCheckedContinuation { continuation in
      let immediate = state.withLock { state -> Result<Value, any Error>? in
        if let result = state.result {
          return result
        }
        state.waiters.append(continuation)
        return nil
      }
      if let immediate {
        continuation.resume(returning: immediate)
      }
    }
  }
}

@MainActor
final class TestGate {
  private var isOpen = false
  private var waiters: [CheckedContinuation<Bool, Never>] = []

  func open() {
    guard !isOpen else { return }
    isOpen = true
    let pending = waiters
    waiters = []
    for waiter in pending {
      waiter.resume(returning: true)
    }
  }

  func wait(file: StaticString = #filePath, line: UInt = #line) async {
    guard !isOpen else { return }

    let timeoutTask = Task { @MainActor in
      try? await Task.sleep(for: .seconds(10))
      guard !self.isOpen else { return }
      let pending = self.waiters
      self.waiters = []
      for waiter in pending {
        waiter.resume(returning: false)
      }
    }
    defer { timeoutTask.cancel() }

    let opened = await withCheckedContinuation { continuation in
      if isOpen {
        continuation.resume(returning: true)
      } else {
        waiters.append(continuation)
      }
    }
    if !opened {
      XCTFail("The gate was never opened", file: file, line: line)
    }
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
  guard let result = await continuation.wait(timeout: .seconds(60)) else {
    XCTFail("Fixture continuation was never resumed", file: file, line: line)
    throw CoreWaitTimeout()
  }
  return try result.get()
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
