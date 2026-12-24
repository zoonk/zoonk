import Foundation
import ZoonkCore

/// Why the school's side turned something down, in the contract's own words, which a build must
/// accept without knowing.
public struct SchoolRefusal: Error, Decodable, Hashable, Sendable {
  public let code: String
  /// Why, in one word, of a `REFUSED`.
  public let reason: String?
  /// Whose name the words need, such as who is signed in here.
  public let name: String?
  /// What the school has now, of something somebody else changed first.
  public let now: JSONValue?

  public init(code: String, reason: String? = nil, name: String? = nil, now: JSONValue? = nil) {
    self.code = code
    self.reason = reason
    self.name = name
    self.now = now
  }

  /// The person proves it's them first, and the same request goes again.
  public var needsSecondStep: Bool { code == "SECOND_STEP_NEEDED" }
  /// What was sent isn't what the operation takes.
  public var isUnfit: Bool { code == "VALIDATION_ERROR" }
  /// Too many wrong tries for one day.
  public var isTooManyTries: Bool { code == "TOO_MANY_TRIES" }
  /// The school's plan is over, so nothing changes there.
  public var isPlanEnded: Bool { code == "PLAN_ENDED" }

  public init(from decoder: any Decoder) throws {
    let error = try decoder.container(keyedBy: Keys.self)
      .nestedContainer(keyedBy: Keys.self, forKey: .error)
    code = try error.decode(String.self, forKey: .code)
    // Another refusal's details have another shape.
    let details = try? error.nestedContainer(keyedBy: Keys.self, forKey: .details)
    reason = try? details?.decodeIfPresent(String.self, forKey: .reason)
    name = try? details?.decodeIfPresent(String.self, forKey: .name)
    now = try? details?.decodeIfPresent(JSONValue.self, forKey: .now)
  }

  private enum Keys: CodingKey {
    case error, code, details, reason, name, now
  }
}

/// It arrived after its person left the school, so the office decides.
public struct HeldForOffice: Error {
  public init() {}
}

/// What became of a change somebody made.
public enum SchoolAnswer<Value: Sendable>: Sendable {
  case done(Value)
  /// Kept for the office to decide: say so, it isn't lost.
  case held
  case refused(SchoolRefusal)
}

extension SchoolAnswer: Equatable where Value: Equatable {}

extension SessionCache where Session == SchoolSessions {
  /// Sends a change and reads `domains` again once it's saved. A refusal is an answer of its own, for
  /// the screen to say why.
  public func change<Value: Sendable>(
    invalidating domains: Set<DataDomain> = [],
    _ write: (AuthenticatedSession) async throws -> Value
  ) async -> MutationResult<SchoolAnswer<Value>> {
    await mutate(
      invalidating: domains,
      wrote: { if case .done = $0 { true } else { false } },
      { session in
        do {
          return .done(try await write(session))
        } catch let refusal as SchoolRefusal {
          return .refused(refusal)
        } catch is HeldForOffice {
          return .held
        }
      })
  }
}
