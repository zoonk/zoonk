import Foundation
import Observation
import ZoonkCore

/// One thing somebody did that the school doesn't have yet.
public struct Waiting<Content: Codable & Sendable>: Codable, Sendable {
  /// Its `Idempotency-Key`: the same however often it's sent, and another as soon as `content` says
  /// something else.
  public let key: UUID
  public let kind: String
  /// What it's about, such as one class's attendance on one day. Said again, it takes the place of
  /// what waited there.
  public let place: String
  /// Whose it is, a `PersonHere.ownerID`.
  public let owner: String
  /// The class or the test, for the words about what isn't sent yet.
  public let label: String
  public let saidAt: Date
  public let content: Content
  /// A try didn't get through, so it's only on this device for now.
  public fileprivate(set) var wasTried: Bool

  public init(
    key: UUID, kind: String, place: String, owner: String, label: String, saidAt: Date,
    content: Content, wasTried: Bool = false
  ) {
    self.key = key
    self.kind = kind
    self.place = place
    self.owner = owner
    self.label = label
    self.saidAt = saidAt
    self.content = content
    self.wasTried = wasTried
  }
}

extension Waiting: Equatable where Content: Equatable {}

/// Something that waits, whatever its kind.
public protocol WaitingChange: Sendable {
  var key: UUID { get }
  var kind: String { get }
  var place: String { get }
  var owner: String { get }
  var label: String { get }
  var saidAt: Date { get }
  var wasTried: Bool { get }
}

extension Waiting: WaitingChange {}

/// What the school did with one.
public enum Sent<Content: Sendable>: Sendable {
  /// It has it, or its office does.
  case saved
  /// It never will.
  case refused
  /// Nor anything else of its kind whose place starts so, such as the other answers of a test that's
  /// over.
  case ended(under: String)
  /// Nothing yet. It goes again.
  case notYet
  /// It stays here as `Content`, for its person to say something about first.
  case asks(Content)
}

/// A kind of change a device keeps until there's a signal. The API needs a key for each.
@MainActor
public protocol WaitingKind<Content>: Sendable {
  associatedtype Content: Codable & Sendable

  var name: String { get }
  /// False while it waits for an answer from its person.
  func isReady(_ content: Content) -> Bool
  /// Throws what `SchoolsClient` throws, which `WaitingChanges` reads as every kind's: only what one
  /// kind answers in its own way is caught here.
  func send(
    _ waiting: Waiting<Content>, as session: AuthenticatedSession
  ) async throws -> Sent<Content>
}

extension WaitingKind {
  public func isReady(_ content: Content) -> Bool { true }
}

/// One the school turned down. It stays, as the work did, until its person was told.
public struct RefusedChange: Codable, Identifiable, Sendable {
  public let id: UUID
  public let kind: String
  public let place: String
  public let label: String
  let owner: String
}

/// Everything done with no signal, sealed on the device until the school has it. In memory first, so
/// a screen never waits for the disk, and sent one at a time in the order it was said: a slow line
/// carries one.
///
/// Only the person who did it sees it or sends it. However they left, it's there again when they're
/// back within two days.
@MainActor
@Observable
public final class WaitingChanges {
  private static let prefix = "waiting:"
  private static let refusedPrefix = "refused:"

  private var all: [any WaitingChange] = []
  private var allRefused: [RefusedChange] = []
  /// Whether something still has to be sent, before a round and after it: the system may stop the app
  /// halfway.
  @ObservationIgnored public var whenWaiting: (Bool) -> Void = { _ in }

  @ObservationIgnored private let kinds: [String: any WaitingKind]
  @ObservationIgnored private let kept: KeptThings
  @ObservationIgnored private let sessions: SchoolSessions
  @ObservationIgnored private let now: () -> Date
  @ObservationIgnored private var loading: Task<Void, Never>?
  @ObservationIgnored private var isLoaded = false
  @ObservationIgnored private var sending: Task<Void, Never>?

  public init(
    kinds: [any WaitingKind], kept: KeptThings, sessions: SchoolSessions,
    now: @escaping () -> Date = { Date() }
  ) {
    self.kinds = Dictionary(uniqueKeysWithValues: kinds.map { ($0.name, $0) })
    self.kept = kept
    self.sessions = sessions
    self.now = now
  }

  /// What waits here of whoever's screens these are, the first said first. Another person signed in
  /// on the same device has theirs sent, and never shown.
  public var own: [any WaitingChange] {
    sessions.current.map { left(by: $0) } ?? []
  }

  /// The ones of theirs the school turned down, until the screen has said so.
  public var refused: [RefusedChange] {
    allRefused.filter { $0.owner == sessions.current?.ownerID }
  }

  public func left(by person: PersonHere) -> [any WaitingChange] {
    all.filter { $0.owner == person.ownerID }
  }

  public func own<Kind: WaitingKind>(_ kind: Kind) -> [Waiting<Kind.Content>] {
    own.filter { $0.kind == kind.name }.compactMap { $0 as? Waiting<Kind.Content> }
  }

  public var hasSomethingToSend: Bool { all.contains(where: canGo) }

  public func acknowledge(_ change: RefusedChange) {
    allRefused.removeAll { $0.id == change.id }
    kept.forget(name(of: change))
  }

  /// Reads what an earlier run of the app left, once. What the device can't open yet stays on the disk
  /// and is read by the next round.
  public func load() async {
    guard !isLoaded else { return }
    if loading == nil { loading = Task { await readAll() } }
    await loading?.value
  }

  private func readAll() async {
    defer { loading = nil }
    var left: [any WaitingChange] = []

    do {
      for kind in kinds.values { left += try await read(kind) }
      allRefused += try await kept.read(RefusedChange.self, prefix: Self.refusedPrefix)
      // What was said since stands.
      all = (left.filter { latest($0) == nil } + all).sorted { $0.saidAt < $1.saidAt }
      isLoaded = true
    } catch {
      // It isn't lost.
    }
  }

  private func read<Kind: WaitingKind>(_ kind: Kind) async throws -> [any WaitingChange] {
    try await kept.read(Waiting<Kind.Content>.self, prefix: "\(Self.prefix)\(kind.name):")
  }

  /// Keeps what whoever is signed in just said and sends it. `content` is given what still waited
  /// about the same thing.
  public func put<Kind: WaitingKind>(
    _ kind: Kind, place: String, label: String,
    content: @escaping (_ before: Waiting<Kind.Content>?) -> Kind.Content
  ) {
    guard let owner = sessions.current?.ownerID else { return }

    let put = { [self] in
      let before = find(kind.name, owner, place) as? Waiting<Kind.Content>
      replace(
        Waiting(
          key: UUID(), kind: kind.name, place: place, owner: owner, label: label, saidAt: now(),
          content: content(before), wasTried: before?.wasTried ?? false))
      send()
    }

    if isLoaded {
      put()
    } else {
      Task {
        await load()
        put()
      }
    }
  }

  /// What waited about something that's over never gets there, and its person hears so once. False
  /// when nothing did.
  @discardableResult
  public func turnDown(_ kind: String, under start: String) -> Bool {
    turnDown(all.filter { $0.kind == kind && $0.place.hasPrefix(start) })
  }

  /// The first one speaks for all of them.
  @discardableResult
  private func turnDown(_ gone: [any WaitingChange]) -> Bool {
    guard let one = gone.first else { return false }
    gone.forEach(remove)
    let refused = RefusedChange(
      id: one.key, kind: one.kind, place: one.place, label: one.label, owner: one.owner)
    allRefused.append(refused)
    kept.keep(refused, as: name(of: refused), of: refused.owner, isUnsent: true)
    return true
  }

  /// Sends everything that can go now, and returns once each was tried, or once whoever asked can't
  /// wait any longer.
  public func sendAll() async {
    let round = send()
    let isOver = AsyncStream<Void> { over in
      Task {
        await round.value
        over.finish()
      }
    }

    for await _ in isOver {}
  }

  /// Asked again while one round goes on, it's the same round.
  @discardableResult
  public func send() -> Task<Void, Never> {
    if let sending { return sending }
    let round = Task { await sendEach() }
    sending = round
    return round
  }

  private func sendEach() async {
    defer { sending = nil }
    await load()
    if hasSomethingToSend { whenWaiting(true) }
    var tried: Set<UUID> = []

    // Read again each time: what was drawn from the list may have been said again since.
    while let next = all.first(where: { !tried.contains($0.key) && canGo($0) }),
      let kind = kinds[next.kind]
    {
      tried.insert(next.key)
      guard await send(next, of: kind) else { break }
    }

    whenWaiting(!isLoaded || hasSomethingToSend)
  }

  private func canGo(_ one: any WaitingChange) -> Bool {
    guard session(of: one.owner) != nil, let kind = kinds[one.kind] else { return false }
    return isReady(one, of: kind)
  }

  private func isReady<Kind: WaitingKind>(_ one: any WaitingChange, of kind: Kind) -> Bool {
    (one as? Waiting<Kind.Content>).map { kind.isReady($0.content) } ?? false
  }

  private func session(of owner: String) -> AuthenticatedSession? {
    sessions.here.people.first { $0.ownerID == owner }?.session
  }

  /// False when the line is down, for the others too.
  private func send<Kind: WaitingKind>(_ change: any WaitingChange, of kind: Kind) async -> Bool {
    guard let one = change as? Waiting<Kind.Content>, let session = session(of: one.owner) else {
      return true
    }

    var isLineUp = true
    let sent: Sent<Kind.Content>

    do {
      sent = try await kind.send(one, as: session)
    } catch {
      isLineUp = error as? APIError != .network
      if error as? APIError == .unauthorized { await sessions.expire(session) }
      sent = Self.read(error)
    }

    // An answer to something said again since changes nothing.
    guard latest(one)?.key == one.key else { return isLineUp }

    switch sent {
    case .saved:
      remove(one)
    case .refused:
      turnDown([one])
    case .ended(let start):
      turnDown(one.kind, under: start)
    case .notYet:
      var tried = one
      tried.wasTried = true
      all = all.map { $0.key == one.key ? tried : $0 }
    case .asks(let content):
      replace(
        Waiting(
          key: UUID(), kind: one.kind, place: one.place, owner: one.owner, label: one.label,
          saidAt: one.saidAt, content: content))
    }

    return isLineUp
  }

  /// What went wrong, of any kind of change.
  private static func read<Content>(_ error: any Error) -> Sent<Content> {
    switch error {
    case is HeldForOffice: .saved
    // Somebody else is signed in where it went, or it's asked for later. Nothing is wrong with it.
    case let refusal as SchoolRefusal: refusal.isForLater ? .notYet : .refused
    case APIError.notFound: .refused
    default: .notYet
    }
  }

  private func find(_ kind: String, _ owner: String, _ place: String) -> (any WaitingChange)? {
    all.first { $0.kind == kind && $0.owner == owner && $0.place == place }
  }

  private func latest(_ one: any WaitingChange) -> (any WaitingChange)? {
    find(one.kind, one.owner, one.place)
  }

  private func replace(_ next: Waiting<some Codable & Sendable>) {
    if let before = latest(next) { all.removeAll { $0.key == before.key } }
    all.append(next)
    kept.keep(next, as: name(of: next), of: next.owner, isUnsent: true)
  }

  private func remove(_ one: any WaitingChange) {
    all.removeAll { $0.key == one.key }
    kept.forget(name(of: one))
  }

  private func name(of refused: RefusedChange) -> String { "\(Self.refusedPrefix)\(refused.id)" }

  private func name(of one: any WaitingChange) -> String {
    "\(Self.prefix)\(one.kind):\(one.owner):\(one.place)"
  }
}

extension SchoolRefusal {
  /// Nothing is wrong with what was sent: it goes again.
  var isForLater: Bool { reason == "otherPerson" || isTooManyTries }
}
