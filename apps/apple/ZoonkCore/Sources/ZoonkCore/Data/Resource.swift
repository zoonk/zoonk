import Foundation
import Observation

@MainActor
public protocol CachedResource: AnyObject, Sendable {
  var audience: ResourceAudience { get }
  var domains: Set<DataDomain> { get }
  /// How many reads failed with nothing to show instead, not counting an offline device's or a
  /// missing resource's.
  var failedReads: Int { get }
  /// It couldn't be shown because the answer needs a newer version of the app.
  var needsUpdate: Bool { get }
  /// Whose session it reads with now; nil while nobody is signed in.
  var reader: AnyHashable? { get }
  func load() async
  func show() async
  func prepare() async
  func refresh() async
  func invalidate()
  func followSession()
  func beginViewing()
  func endViewing()
}

@MainActor
@Observable
public final class Resource<Value: Equatable & Sendable>: CachedResource {
  public typealias Fetch = (AuthenticatedSession?) async throws -> Value?

  /// Only for content that's already shown; a first load is `.loading`.
  public private(set) var isRefreshing = false
  private var storedState = LoadState<Value>.idle
  private var refreshError: APIError?
  public private(set) var failedReads = 0

  public let audience: ResourceAudience
  public let domains: Set<DataDomain>

  /// Changes whenever the shown value is replaced or dropped, so work that started from one value,
  /// such as loading its next page, can tell it's gone.
  public private(set) var revision = 0

  @ObservationIgnored private let fetch: Fetch
  @ObservationIgnored private let isEmpty: (Value) -> Bool
  @ObservationIgnored private let maxAge: Duration
  @ObservationIgnored private let now: () -> ContinuousClock.Instant
  @ObservationIgnored private let session: any CacheSession
  public private(set) var isInvalidated = false
  /// Keeps a persistent failure (a 5xx, an undecodable response) from refetching on every redraw.
  @ObservationIgnored private var hasSettledOnFailure = false
  @ObservationIgnored private var loadedAt: ContinuousClock.Instant?
  @ObservationIgnored private var owner: AuthenticatedSession?
  @ObservationIgnored private var request: (id: Int, task: Task<Void, Never>)?
  @ObservationIgnored private var requestCount = 0
  @ObservationIgnored private var droppedRequests = 0
  @ObservationIgnored private var viewers = 0

  public init(
    audience: ResourceAudience,
    domains: Set<DataDomain>,
    maxAge: Duration,
    now: @escaping () -> ContinuousClock.Instant,
    session: any CacheSession,
    isEmpty: @escaping (Value) -> Bool,
    fetch: @escaping Fetch
  ) {
    self.audience = audience
    self.domains = domains
    self.maxAge = maxAge
    self.now = now
    self.session = session
    self.isEmpty = isEmpty
    self.fetch = fetch
    owner = audience == .everyone ? nil : session.authenticatedSession
  }

  /// Reading it follows the session, so a screen never shows another session's data, not even for
  /// the frame before `AppCache` drops it.
  public var state: LoadState<Value> {
    // Read before the session check: a screen first drawn while the value is hidden (another
    // session's, or none yet after a restored sign-in) must still redraw once it loads.
    let storedState = storedState

    guard audience == .everyone || owner == session.authenticatedSession else {
      return .idle
    }

    return storedState
  }

  public var value: Value? {
    guard case .loaded(let value) = state else {
      return nil
    }

    return value
  }

  public var needsUpdate: Bool {
    if case .failed(.updateNeeded) = state { true } else { false }
  }

  public var reader: AnyHashable? {
    session.authenticatedSession.map { AnyHashable($0) }
  }

  /// The last read failed, whatever is still shown from before it.
  public var lastReadFailed: Bool {
    refreshError != nil
  }

  /// Editors must revalidate invalidated content before deriving an answer from it.
  public var freshState: LoadState<Value> {
    let state = state
    guard state.hasContent, isInvalidated else {
      return state
    }

    if let refreshError {
      return .failed(refreshError)
    }

    return .loading
  }

  public var freshValue: Value? {
    guard case .loaded(let value) = freshState else {
      return nil
    }

    return value
  }

  /// A call while a request runs waits for that request instead of starting another.
  public func load() async {
    followSession()

    guard canRequest, !storedState.hasContent || isStale else {
      return
    }

    await run()
  }

  /// `load()`, except that after a failed request it waits for a retry, pull to refresh, the
  /// foreground or an invalidation instead of asking again each time the screen redraws.
  public func show() async {
    followSession()

    guard !hasSettledOnFailure else {
      return
    }

    await load()
  }

  /// For a screen a task covers: loads only when nothing is there yet, so it's ready once
  /// uncovered. What's already there waits, stale or not, for the screen to be shown again.
  public func prepare() async {
    followSession()

    guard canRequest, !storedState.hasContent, !hasSettledOnFailure else {
      return
    }

    await run()
  }

  public func refresh() async {
    followSession()

    guard canRequest else {
      return
    }

    await run()
  }

  /// A screen showing it revalidates now, a failed load included; otherwise the next time a screen
  /// loads it. A response already on its way may predate the mutation, so it's discarded, and a call
  /// waiting for it waits for a new read instead.
  public func invalidate() {
    invalidate(rereadsWhileShown: true)
  }

  /// `false` is for an answer only a screen's opening asks for: a screen already showing it waits
  /// for its next opening, while a call waiting for a dropped read still gets a new one.
  public func invalidate(rereadsWhileShown: Bool) {
    isInvalidated = true
    refreshError = nil
    hasSettledOnFailure = false

    guard request != nil || storedState != .idle else {
      return
    }

    if request != nil {
      droppedRequests += 1
    }

    cancelRequest()

    guard rereadsWhileShown, viewers > 0, canRequest else {
      return
    }

    Task {
      await run()
    }
  }

  /// Does nothing when no value is shown. A read already on its way predates the change, so it's
  /// discarded.
  public func update(_ transform: (Value) -> Value) {
    guard case .loaded(let value) = state else {
      return
    }

    cancelRequest()
    let updated = transform(value)
    storedState = isEmpty(updated) ? .empty : .loaded(updated)
    revision += 1
  }

  /// What the device kept from before: shown while there's nothing else and never fresh, so it's still
  /// asked for, and a failed read keeps it.
  public func offer(_ value: Value) {
    followSession()

    guard canRequest, !storedState.hasContent else {
      return
    }

    isRefreshing = request != nil
    storedState = .loaded(value)
    revision += 1
  }

  /// Adds the page that `read` gets after the shown value, unless that value is replaced meanwhile.
  /// Returns the failure to show, if any. An unauthorized answer expires the session given instead.
  public func addPage(
    expiring identity: AuthenticatedSession? = nil,
    read: @MainActor () async throws -> Value,
    append: (_ current: inout Value, _ next: Value) -> Void
  ) async -> APIError? {
    let shown = revision

    do {
      let next = try await read()

      guard revision == shown else {
        return nil
      }

      update { current in
        var updated = current
        append(&updated, next)
        return updated
      }

      return nil
    } catch {
      let error = apiError(from: error)

      if let identity, case APIError.unauthorized = error {
        await session.expire(identity)
        return nil
      }

      guard revision == shown, !(error is CancellationError) else {
        return nil
      }

      return error as? APIError ?? .unavailable
    }
  }

  public func followSession() {
    guard audience != .everyone, owner != session.authenticatedSession else {
      return
    }

    cancelRequest()
    owner = session.authenticatedSession
    storedState = .idle
    loadedAt = nil
    isInvalidated = false
    refreshError = nil
    hasSettledOnFailure = false
    revision += 1
  }

  public func beginViewing() {
    viewers += 1
  }

  public func endViewing() {
    viewers -= 1
  }

  private var canRequest: Bool {
    audience != .signedIn || owner != nil
  }

  private var isStale: Bool {
    guard !isInvalidated, let loadedAt else {
      return true
    }

    return now() - loadedAt > maxAge
  }

  private func run() async {
    let dropped = droppedRequests
    let shown = revision
    await awaitRequest()

    if droppedRequests != dropped, revision == shown, !hasSettledOnFailure, !Task.isCancelled {
      await run()
    }
  }

  private func awaitRequest() async {
    if let request {
      await request.task.value
      return
    }

    requestCount += 1
    let id = requestCount
    let owner = owner
    hasSettledOnFailure = false
    refreshError = nil

    if storedState.hasContent {
      isRefreshing = true
    } else {
      storedState = .loading
    }

    let task = Task {
      let result: Result<Value?, Error>

      do {
        result = .success(try await fetch(owner))
      } catch {
        result = .failure(error)
      }

      await finish((id: id, owner: owner, result: result))
    }

    request = (id: id, task: task)
    await task.value
  }

  private func finish(
    _ response: (id: Int, owner: AuthenticatedSession?, result: Result<Value?, Error>)
  ) async {
    guard request?.id == response.id else {
      return
    }

    request = nil
    isRefreshing = false

    guard audience == .everyone || response.owner == session.authenticatedSession else {
      followSession()
      return
    }

    switch response.result {
    case .success(let value):
      storedState = value.flatMap { isEmpty($0) ? nil : LoadState.loaded($0) } ?? .empty
      loadedAt = now()
      isInvalidated = false
      revision += 1
    case .failure(let error):
      await fail(apiError(from: error), owner: response.owner)
    }
  }

  private func fail(_ error: Error, owner: AuthenticatedSession?) async {
    if error is CancellationError {
      if storedState == .loading {
        storedState = .idle
      }

      return
    }

    hasSettledOnFailure = true
    refreshError = error as? APIError ?? .unavailable

    switch error as? APIError ?? .unavailable {
    case .unauthorized:
      storedState = .idle
      revision += 1

      if let owner {
        await session.expire(owner)
      }
    case .notFound:
      storedState = .failed(.notFound)
      revision += 1
    case .network where !storedState.hasContent:
      storedState = .failed(.network)
    case let error where !storedState.hasContent:
      storedState = .failed(error)
      failedReads += 1
    case .network, .unavailable, .updateNeeded:
      break
    }
  }

  private func cancelRequest() {
    request?.task.cancel()
    request = nil
    isRefreshing = false

    if storedState == .loading {
      storedState = .idle
    }
  }
}
