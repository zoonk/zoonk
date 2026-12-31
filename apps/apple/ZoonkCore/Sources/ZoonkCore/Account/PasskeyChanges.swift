import Observation

/// The passkeys one visit to the profile adds and deletes, and how each asks the person to prove
/// it's them. The page keeps it in `@State` and calls `leave()` as it goes away.
@MainActor
@Observable
public final class PasskeyChanges {
  /// None of their passkeys confirmed it and a code still can. It stays until it's settled, so
  /// someone who lost the device with their passkey has time to reach the code.
  public private(set) var unconfirmed: PasskeyChange?
  /// The emailed code a change waits for; nil closes its sheet.
  public var codeEntry: EmailCodeEntry? {
    didSet {
      if codeEntry !== oldValue {
        oldValue?.leave()
      }
    }
  }
  private var latest: PasskeyChange?
  private let request = VisitRequest<AccountFailure>()

  public init() {}

  public var running: PasskeyChange? {
    request.isRunning ? latest : nil
  }

  public var hasStarted: Bool {
    latest != nil
  }

  public var failure: AccountFailure? {
    request.outcome
  }

  public func start(
    _ change: PasskeyChange, in store: PasskeysStore, with prompt: any PasskeyPrompting
  ) {
    unconfirmed = nil
    run(change, in: store, with: prompt) { await store.make(change, with: prompt) }
  }

  public func emailCode(in store: PasskeysStore, with prompt: any PasskeyPrompting) {
    if let unconfirmed {
      run(unconfirmed, in: store, with: prompt) { .codeNeeded }
    }
  }

  public func leave() {
    request.leave()
    codeEntry = nil
    unconfirmed = nil
  }

  private func run(
    _ change: PasskeyChange, in store: PasskeysStore, with prompt: any PasskeyPrompting,
    _ work: @escaping @MainActor () async -> PasskeyChangeEnd
  ) {
    latest = change
    request.run { [self] in
      let end = await work()

      guard !Task.isCancelled else {
        return nil
      }

      switch end {
      case .done, .dropped:
        return nil
      case .codeNeeded:
        return await askForCode(change, in: store, with: prompt)
      case .unconfirmed:
        unconfirmed = change
        return nil
      case .failed(let failure):
        return failure
      }
    }
  }

  private func askForCode(
    _ change: PasskeyChange, in store: PasskeysStore, with prompt: any PasskeyPrompting
  ) async -> AccountFailure? {
    let session = store.session

    guard let owner = session.authenticatedSession, let email = session.account?.user.email else {
      return nil
    }

    let delivery = await session.sendAccountEmailCode()

    guard delivery == .sent, !Task.isCancelled else {
      return delivery.failure
    }

    codeEntry = EmailCodeEntry(email: email) {
      await session.sendAccountEmailCode().failure
    } verify: { [weak self] code in
      let answer = await store.ask(change, proof: .emailCode(code), as: owner, with: prompt)

      switch answer {
      case .done(.codeRefused(let failure)):
        return failure
      case .failed(let error):
        return AccountFailure(passkeyChange: error)
      case .done, .obsolete:
        self?.goOn(change, after: answer, as: owner, in: store, with: prompt)
        return nil
      }
    }

    return nil
  }

  private func goOn(
    _ change: PasskeyChange, after answer: MutationResult<PasskeyAnswer>,
    as owner: AuthenticatedSession, in store: PasskeysStore, with prompt: any PasskeyPrompting
  ) {
    guard !Task.isCancelled else {
      return
    }

    codeEntry = nil
    unconfirmed = nil
    run(change, in: store, with: prompt) {
      await store.finish(change, after: answer, as: owner, with: prompt)
    }
  }
}
