import Observation

/// An adult proves it's them with a code we email, asked only when something they do needs it, and
/// that goes on by itself with nothing typed twice. The app shows its sheet while `isAsked`.
@MainActor
@Observable
public final class SecondStep {
  public private(set) var isAsked = false
  /// Everything that waits for the same answer: a page's two reads ask once.
  @ObservationIgnored private var waiting: [CheckedContinuation<Bool, Never>] = []

  public init() {}

  /// Runs `request`, and again once they passed when it needed this. Somebody who closes the sheet
  /// changed their mind: the refusal goes on to whoever asked, who says nothing about it.
  public func around<Value: Sendable>(_ request: () async throws -> Value) async throws -> Value {
    do {
      return try await request()
    } catch let refusal as SchoolRefusal where refusal.needsSecondStep {
      guard await ask() else { throw refusal }
      return try await request()
    }
  }

  /// The right code was typed, or the sheet was closed without one.
  public func settle(passed: Bool) {
    isAsked = false
    let asked = waiting
    waiting = []
    for one in asked { one.resume(returning: passed) }
  }

  private func ask() async -> Bool {
    await withCheckedContinuation { continuation in
      waiting.append(continuation)
      isAsked = true
    }
  }
}
