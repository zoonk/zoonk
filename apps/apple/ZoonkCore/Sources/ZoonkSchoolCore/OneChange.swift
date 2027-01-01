import Foundation
import Observation
import ZoonkCore

/// Why a change wasn't saved.
public enum ChangeProblem: Hashable, Sendable {
  /// Nobody answered, or something broke.
  case failed
  /// The school's one word for it.
  case refused(String?)

  public init(_ refusal: SchoolRefusal) {
    self = .refused(refusal.isTooManyTries ? "tooMany" : refusal.reason)
  }

  public var reason: String? {
    if case .refused(let reason) = self { reason } else { nil }
  }
}

/// One change at a time from a page or its sheet, and how it ended. One sent again as it was keeps
/// its key, so a try the phone never heard back from is saved once. Whoever leaves the page still
/// sends what they sent: only what it would have shown or opened there is gone.
@MainActor
@Observable
public final class OneChange {
  /// What's being saved, by the name its button gave it.
  public private(set) var running: String?
  public private(set) var problem: ChangeProblem?

  @ObservationIgnored private var sent: (what: AnyHashable, key: UUID)?
  @ObservationIgnored private var visit = 0
  /// What came back while another page stood over this one.
  @ObservationIgnored private var held: (@MainActor () -> Void)?

  /// Something opened over the page, such as a call for help, and the page is still there under it:
  /// how the change ended waits until it's seen again. For a page the school goes on without, since
  /// what was answered can't be answered again.
  public var isCovered = false {
    didSet {
      guard !isCovered, let held else { return }
      self.held = nil
      held()
    }
  }

  public init() {}

  /// `what` is all of the change, and `then` follows it once it's saved, for as long as its page
  /// is there.
  public func run<Value: Sendable>(
    _ name: String, _ what: some Hashable,
    _ write: @escaping @MainActor (_ key: UUID) async -> MutationResult<SchoolAnswer<Value>>,
    then next: @escaping @MainActor (Value) -> Void = { _ in }
  ) {
    guard running == nil else { return }
    let key = sent.flatMap { $0.what == AnyHashable(what) ? $0.key : nil } ?? UUID()
    let mine = visit
    sent = (what, key)
    running = name
    problem = nil

    Task {
      let result = await write(key)
      running = nil

      switch result {
      case .done(.done(let value)):
        sent = nil
        if visit == mine { show { next(value) } }
      // Kept for the office, which has it now.
      case .done(.held): sent = nil
      case .done(.refused(let refusal)): settle(ChangeProblem(refusal), in: mine)
      case .failed: settle(.failed, in: mine)
      case .obsolete: break
      }
    }
  }

  public func forgetProblem() {
    problem = nil
  }

  public func leave() {
    visit += 1
    problem = nil
    held = nil
  }

  private func settle(_ problem: ChangeProblem, in asked: Int) {
    if visit == asked { show { self.problem = problem } }
  }

  private func show(_ end: @escaping @MainActor () -> Void) {
    if isCovered { held = end } else { end() }
  }
}
