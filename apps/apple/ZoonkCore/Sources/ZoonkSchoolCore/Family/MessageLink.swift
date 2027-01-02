import Foundation
import Observation
import ZoonkCore

/// Whoever holds the link one message came with, and nobody signed in. What's read by it goes in a
/// cache of its own, so nothing of it reaches the screens of whoever has the app, and all of it
/// goes as the message closes.
@MainActor
@Observable
public final class MessageLink: CacheSession {
  public enum State: Hashable, Sendable {
    /// It was taken back, or nobody sent it.
    case gone
    /// Too old, or its messages were stopped: a code opens what it did and the rest.
    case ended
    case open
  }

  public private(set) var state: State
  public let held: String
  public let authenticatedSession: AuthenticatedSession?

  /// Any page can open the app with any words after the `#`.
  public init(_ held: String) {
    let isOurs = held.wholeMatch(of: /[A-Za-z0-9_\-]{1,120}/) != nil
    self.held = held
    state = isOurs ? .open : .gone
    authenticatedSession =
      isOurs ? AuthenticatedSession(bearerToken: held, door: .message) : nil
  }

  /// Signs nobody out: there's nobody.
  public func expire(_ session: AuthenticatedSession) async {
    state = .gone
  }

  public func whenChanged(_ reread: @escaping @MainActor (Set<DataDomain>) -> Void) {}

  /// Runs what's asked by the link, noticing when it no longer opens anything.
  public func noticing<Value>(_ ask: () async throws -> Value) async throws -> Value {
    do {
      return try await ask()
    } catch let refusal as SchoolRefusal where refusal.reason == "linkEnded" {
      state = .ended
      throw refusal
    } catch APIError.notFound {
      state = .gone
      throw APIError.notFound
    }
  }
}
