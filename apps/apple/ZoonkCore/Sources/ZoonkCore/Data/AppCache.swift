import Foundation

@MainActor
public final class AppCache {
  public static let defaultMaxAge = Duration.seconds(5 * 60)

  public let session: SessionStore
  private let now: () -> ContinuousClock.Instant
  private var resources: [WeakResource] = []

  public init(
    session: SessionStore,
    now: @escaping () -> ContinuousClock.Instant = { ContinuousClock.now }
  ) {
    self.session = session
    self.now = now
    session.subscriptionChanged = { [weak self] in
      self?.invalidate([.allowance, .userSubscription])
    }
    // Certificates and the buddy say the name, and the learner's page and its code the username.
    session.profileChanged = { [weak self] in
      self?.invalidate([.userSession])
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
