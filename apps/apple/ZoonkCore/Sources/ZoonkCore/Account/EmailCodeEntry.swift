import Observation

/// The code already on its way to `email`, while someone types it. The page that asked for it keeps
/// this and calls `leave()` as it goes away.
@MainActor
@Observable
public final class EmailCodeEntry: Identifiable {
  public let email: String
  public var code = EmailVerificationCode()
  public private(set) var didResend = false
  private var isSending = false
  @ObservationIgnored private let send: @MainActor () async -> AccountFailure?
  @ObservationIgnored private let verify: @MainActor (_ code: String) async -> AccountFailure?
  private let request = VisitRequest<AccountFailure>()

  public init(
    email: String, send: @escaping @MainActor () async -> AccountFailure?,
    verify: @escaping @MainActor (_ code: String) async -> AccountFailure?
  ) {
    self.email = email
    self.send = send
    self.verify = verify
  }

  public var failure: AccountFailure? {
    code.displayedFailure(request.outcome)
  }

  public var isResending: Bool {
    request.isRunning && isSending
  }

  public var isVerifying: Bool {
    request.isRunning && !isSending
  }

  public func submit() {
    guard code.canSubmit, !request.isRunning else {
      return
    }

    let submittedCode = code.normalized
    didResend = false
    isSending = false
    request.run { [verify] in
      await verify(submittedCode)
    } then: { [self] failure in
      code.recordFailure(failure, for: submittedCode)
    }
  }

  public func resend() {
    guard !request.isRunning else {
      return
    }

    didResend = false
    isSending = true
    request.run { [send] in
      await send()
    } then: { [self] failure in
      if failure == nil {
        code = EmailVerificationCode()
        didResend = true
      }
    }
  }

  public func leave() {
    request.leave()
  }
}
