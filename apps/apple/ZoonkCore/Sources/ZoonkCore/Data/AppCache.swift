import Foundation

/// Whose session a cache reads and writes with: a learner's account, or a school's student.
@MainActor
public protocol CacheSession: AnyObject, Observable {
  var authenticatedSession: AuthenticatedSession? { get }
  /// The server refused it, so it ends here too.
  func expire(_ authenticatedSession: AuthenticatedSession) async
  /// `reread` hears what to read again when something the session itself keeps changes.
  func whenChanged(_ reread: @escaping @MainActor (Set<DataDomain>) -> Void)
}

extension SessionStore: CacheSession {
  public func whenChanged(_ reread: @escaping @MainActor (Set<DataDomain>) -> Void) {
    subscriptionChanged = { reread([.allowance, .userSubscription]) }
    // Certificates and the buddy say the name, and the learner's page and its code the username.
    profileChanged = { reread([.userSession]) }
  }
}

/// The learner's own.
public typealias AppCache = SessionCache<SessionStore>

@MainActor
public final class SessionCache<Session: CacheSession> {
  public static var defaultMaxAge: Duration { .seconds(5 * 60) }

  public let session: Session
  private let now: () -> ContinuousClock.Instant
  private var resources: [WeakResource] = []

  public init(
    session: Session,
    now: @escaping () -> ContinuousClock.Instant = { ContinuousClock.now }
  ) {
    self.session = session
    self.now = now
    session.whenChanged { [weak self] domains in
      self?.invalidate(domains)
    }
    session.photoChangedElsewhere = { [weak self] in
      self?.invalidate([.myPage, .pageMission])
    }
  }

  /// A fetch returning nil is empty too.
  public func resource<Value: Equatable & Sendable>(
    audience: ResourceAudience,
    domains: Set<DataDomain> = [],
    maxAge: Duration = defaultMaxAge,
    isEmpty: @escaping (Value) -> Bool = { _ in false },
    fetch: @escaping Resource<Value>.Fetch
  ) -> Resource<Value> {
    let resource = Resource(
      audience: audience,
      domains: domains,
      maxAge: maxAge,
      now: now,
      session: session,
      isEmpty: isEmpty,
      fetch: fetch)
    resources.removeAll { $0.resource == nil }
    resources.append(WeakResource(resource: resource))
    return resource
  }

  public func invalidate(_ domains: Set<DataDomain>) {
    for resource in liveResources where !resource.domains.isDisjoint(with: domains) {
      resource.invalidate()
    }
  }

  public func followSession() {
    for resource in liveResources {
      resource.followSession()
    }
  }

  private var liveResources: [any CachedResource] {
    resources.compactMap(\.resource)
  }
}

extension Dictionary where Value: CachedResource {
  /// The resource at `key`, made the first time it's asked for. A store marks its dictionary
  /// `@ObservationIgnored`, or every call would count as a change to the screens reading it.
  @MainActor
  public mutating func kept(_ key: Key, make: () -> Value) -> Value {
    if let resource = self[key] {
      return resource
    }

    let resource = make()
    self[key] = resource
    return resource
  }
}

private struct WeakResource {
  weak var resource: (any CachedResource)?
}
