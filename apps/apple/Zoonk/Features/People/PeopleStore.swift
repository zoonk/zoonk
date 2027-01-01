import Foundation
import Observation

@MainActor
@Observable
final class PeopleStore {
  let mission: Resource<PageMission>
  let own: Resource<OwnPage>
  let share: Resource<PeopleSchema.OwnShare>
  let domain: Resource<PeopleSchema.OwnDomainState>
  let suggestions: Resource<[PeopleSchema.InterestSuggestion]>
  let following: Resource<[PeopleSchema.FollowedPerson]>
  let blocked: Resource<PeopleSchema.BlockedPeople>

  private let api: PeopleAPI
  private let cache: AppCache
  private let saves: LearnerSaves
  /// The file each run reads, named on the page while it's read. One sent from elsewhere has no name.
  private(set) var cvNames: [String: String] = [:]
  /// The switches moved and not saved yet, in the order they were.
  private var moved: [Move] = []
  @ObservationIgnored private var persons: [String: Resource<Person>] = [:]
  @ObservationIgnored private var lists: [PeopleList: Resource<PeopleBatch>] = [:]
  @ObservationIgnored private var ties: [String: Resource<PeopleSchema.PersonTie>] = [:]
  @ObservationIgnored private var projects: [Item: Resource<PeopleSchema.PublicProject>] = [:]
  @ObservationIgnored private var skills: [Item: Resource<PeopleSchema.PublicSkill>] = [:]

  struct Item: Hashable, Identifiable {
    let name: String
    let id: String
  }

  private struct Move {
    let id: UUID
    let owner: AuthenticatedSession?
    let edit: PageEdit
    let saving: Task<PageIssue?, Never>
  }

  init(api: PeopleAPI, cache: AppCache) {
    self.api = api
    self.cache = cache
    saves = LearnerSaves(cache: cache)
    func privateRead<T: Equatable & Sendable>(
      _ domains: Set<DataDomain>, _ read: @escaping (String) async throws -> T?
    ) -> Resource<T> {
      cache.resource(audience: .signedIn, domains: domains) { session in
        guard let token = session?.bearerToken else { return nil }
        return try await read(token)
      }
    }
    mission = privateRead([.pageMission]) { token in
      try await api.clients.perform(token: token) { client in
        try PracticeJSON.recode(try await client.getPageMission().ok.body.json.pageMission)
      }
    }
    own = privateRead([.userSession, .userSubscription, .certificates, .myPage]) {
      try await api.page(token: $0)
    }
    share = privateRead([.userSession, .userSubscription, .pageAddress]) { token in
      try await api.clients.perform(token: token) { try await $0.getOwnShare().ok.body.json }
    }
    domain = privateRead([.userSession, .userSubscription, .pageAddress]) {
      try await api.domain(token: $0)
    }
    suggestions = privateRead([.myPage, .followedBrands]) { try await api.interests(token: $0) }
    following = privateRead([.followedPeople]) { try await api.following(token: $0) }
    blocked = privateRead([.blockedPeople]) { token in
      try await api.clients.perform(token: token) { try await $0.listBlockedPeople().ok.body.json }
    }
  }

  func person(_ name: String) -> Resource<Person> {
    persons.kept(name) {
      cache.resource(audience: .viewer, domains: [.publicPages, .blockedPeople], maxAge: .zero) {
        [api] session in
        try await api.person(name, token: session?.bearerToken)
      }
    }
  }

  func project(_ item: Item) -> Resource<PeopleSchema.PublicProject> {
    projects.kept(item) {
      cache.resource(audience: .viewer, domains: [.publicPages, .blockedPeople], maxAge: .zero) {
        [api] session in
        try await api.project(item.name, id: item.id, token: session?.bearerToken)
      }
    }
  }

  func skill(_ item: Item) -> Resource<PeopleSchema.PublicSkill> {
    skills.kept(item) {
      cache.resource(audience: .viewer, domains: [.publicPages, .blockedPeople], maxAge: .zero) {
        [api] session in
        try await api.skill(item.name, id: item.id, token: session?.bearerToken)
      }
    }
  }

  func tie(_ name: String) -> Resource<PeopleSchema.PersonTie> {
    ties.kept(name) {
      cache.resource(audience: .signedIn, domains: [.followedPeople]) { [api] session in
        guard let token = session?.bearerToken else { return nil }
        return try await api.clients.perform(token: token) {
          try await $0.getPersonFollow(path: .init(username: name)).ok.body.json
        }
      }
    }
  }

  func list(_ key: PeopleList) -> Resource<PeopleBatch> {
    lists.kept(key) {
      cache.resource(audience: .viewer, domains: [.publicPages, .blockedPeople]) { [api] session in
        try await api.list(key, cursor: nil, token: session?.bearerToken)
      }
    }
  }

  func more(_ key: PeopleList) async -> Bool {
    let rows = list(key)
    guard let cursor = rows.value?.cursor else { return true }
    let token = cache.session.authenticatedSession?.bearerToken
    let failure = await rows.addPage {
      try await api.list(key, cursor: cursor, token: token)
    } append: { current, next in
      var seen = Set(current.people.map(\.username))
      let added = next.people.filter { seen.insert($0.username).inserted }
      var page = next
      page.people = current.people + added
      current = page
    }
    return failure == nil
  }

  func save(_ edit: PageEdit) async -> PageIssue? {
    await change { _, _ in edit }
  }

  /// One's own page as last read, with each switch still saving where it was moved to. A read or
  /// another save landing meanwhile never moves it back.
  var page: OwnPage? {
    own.value.map { page in
      saving.reduce(page) { $1.edit.moving($0) }
    }
  }

  /// The code to hold up, unless it may lead to a username they left: one that couldn't be read again
  /// since a change counts only while it's still where the page opens.
  var openShare: PeopleSchema.OwnShare? {
    if let share = share.freshValue { return share }
    guard let share = share.value, let addresses = own.freshValue?.addresses else { return nil }
    let open = addresses.siteState == .ready ? addresses.site?.value1 : addresses.page
    return share.address.value1.url == open?.url ? share : nil
  }

  var isMoving: Bool { !saving.isEmpty }

  private var saving: [Move] {
    moved.filter { $0.owner == cache.session.authenticatedSession }
  }

  /// Shows a switch where it was moved to at once and sends it after the changes made before it. It
  /// goes on whoever stops waiting for it, and goes back when it isn't taken.
  func move(_ edit: PageEdit) -> Task<PageIssue?, Never> {
    let id = UUID()
    let saving = Task {
      var issue = await save(edit)
      if issue == .failed {
        await own.refresh()
        if !own.lastReadFailed, let page = own.value, edit.moving(page) == page { issue = nil }
      }
      moved.removeAll { $0.id == id }
      return issue
    }
    moved.append(
      Move(id: id, owner: cache.session.authenticatedSession, edit: edit, saving: saving))
    return saving
  }

  /// Waits for the switches still saving: one that hides something and fails would make it public.
  /// Nothing is published then, nor for a caller that left meanwhile. An answer that got lost says
  /// nothing of where the page stands, so it's read again.
  func publish(_ input: PeopleSchema.PagePublicationInput) async -> PageIssue? {
    var allSaved = true
    for move in saving where await move.saving.value != nil { allSaved = false }
    guard !Task.isCancelled else { return .failed }
    guard allSaved else { return .switchNotSaved }
    let issue = await save(.publish(input))
    guard issue == .failed, !Task.isCancelled else { return issue }
    await own.refresh()
    if own.value?.state == ._public { return nil }
    return own.lastReadFailed ? .failed : .stillPrivate
  }

  private func change(_ prepare: @escaping (String, String) async throws -> PageEdit) async
    -> PageIssue?
  {
    guard let userID = cache.session.account?.user.id else { return .failed }
    let result: MutationResult<PageIssue?> = await saves.save { [self] in
      let wrote: MutationResult<Result<OwnPage, PageIssue>> = await cache.mutate(
        invalidating: [.pageMission, .publicPages, .pageAddress],
        wrote: { if case .success = $0 { true } else { false } }
      ) { session in
        let token = session.bearerToken
        do {
          let edit = try await prepare(userID, token)
          guard cache.session.authenticatedSession == session else { throw CancellationError() }
          let page = try await edit.send(api.clients, token: token)
          return .success(page)
        } catch let issue as PageIssue { return .failure(issue) }
      }
      return wrote.map { outcome in
        switch outcome {
        case .success(let page):
          own.update { _ in page }
          cache.session.showPhoto(page.photoUrl)
          suggestions.invalidate()
          return nil
        case .failure(let issue):
          if case .tooYoung = issue { own.invalidate() }
          return issue
        }
      }
    }
    switch result {
    case .done(let issue): return issue
    // It may have saved all the same, with only its answer lost.
    case .failed:
      own.invalidate()
      return .failed
    case .obsolete: return .failed
    }
  }

  func picture(_ data: Data, project: String?) async -> PageIssue? {
    await change { [api] userID, token in
      let url = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        .appendingPathExtension("jpg")
      defer { try? FileManager.default.removeItem(at: url) }
      try data.write(to: url, options: .completeFileProtection)
      let path = try await api.upload(url, userID: userID, token: token)
      if let project { return .picture(project, .init(pathname: path)) }
      return .photo(.init(pathname: path))
    }
  }

  func importCV(_ url: URL) async -> PageIssue? {
    guard let userID = cache.session.account?.user.id else { return .failed }
    let result: MutationResult<PageIssue?> = await saves.save { [self] in
      let answer: MutationResult<Result<String, PageIssue>> = await cache.mutate { identity in
        let token = identity.bearerToken
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        let path = try await api.upload(url, userID: userID, token: token)
        guard identity == cache.session.authenticatedSession else { throw CancellationError() }
        return try await api.importCV(path: path, token: token)
      }
      return answer.map { result in
        switch result {
        case .success(let id):
          cvNames[id] = url.lastPathComponent
          own.update { page in
            var updated = page
            updated.cvGenerationId = id
            return updated
          }
          return nil
        case .failure(let issue): return issue
        }
      }
    }
    if case .done(let issue) = result { return issue }
    return .failed
  }

  /// The page again once the run reading its CV ended, filled or not.
  func readAfterCV() async -> Bool {
    cache.invalidate([.pageMission, .publicPages])
    await own.refresh()
    return !own.lastReadFailed
  }

  func sendCode(email: String, role: String) async -> Result<String, PageIssue> {
    let result: MutationResult<Result<String, PageIssue>> = await cache.mutate { session in
      try await api.clients.perform(token: session.bearerToken) { client in
        switch try await client.createWorkEmailCode(
          path: .init(rowId: role), body: .json(.init(email: email)))
        {
        case .created(let response): return .success(try response.body.json.id)
        case .unauthorized: throw APIError.unauthorized
        case .tooManyRequests: return .failure(.limited)
        case .unprocessableContent: return .failure(.email)
        default: throw APIError.unavailable
        }
      }
    }
    if case .done(let value) = result { return value }
    return .failure(.failed)
  }

  func changePeople(
    _ domains: Set<DataDomain>, _ operation: @escaping (Client) async throws -> Void
  ) async -> Bool {
    let result = await saves.save { [self] in
      await cache.mutate(invalidating: domains) { session in
        try await api.clients.perform(token: session.bearerToken, operation: operation)
      }
    }
    if case .done = result { return true }
    return false
  }

  func follow(_ name: String, on: Bool) async -> Bool {
    await changePeople([.followedPeople]) { client in
      if on {
        _ = try await client.followPerson(path: .init(username: name)).ok
      } else {
        _ = try await client.unfollowPerson(path: .init(username: name)).ok
      }
    }
  }

  func block(_ name: String, on: Bool) async -> Bool {
    await changePeople([.blockedPeople, .followedPeople]) { client in
      if on {
        _ = try await client.blockPerson(path: .init(username: name)).ok
      } else {
        _ = try await client.unblockPerson(path: .init(username: name)).ok
      }
    }
  }
}

extension PeopleAPI {
  func upload(_ file: URL, userID: String, token: String) async throws -> String {
    let ext = OnboardingStore.uploadExtension(file.lastPathComponent)
    let path = "sources/\(userID)/\(UUID().uuidString.lowercased())\(ext)"
    try await OnboardingAPI(clients: clients).upload(
      file: file, pathname: path, token: token, forPage: true)
    return path
  }
}

extension PeopleStore {
  func report(_ name: String, project: String?, body: PeopleSchema.ReportInput) async -> Bool {
    let send: (Client) async throws -> Void = { client in
      if let project {
        _ = try await client.reportPersonProject(
          path: .init(username: name, projectId: project), body: .json(body)
        ).noContent
      } else {
        _ = try await client.reportPerson(path: .init(username: name), body: .json(body)).noContent
      }
    }
    if cache.session.authenticatedSession != nil { return await changePeople([], send) }
    do {
      try await api.clients.perform(token: nil, operation: send)
      return cache.session.authenticatedSession == nil && !Task.isCancelled
    } catch { return false }
  }

  func sawNews(_ name: String) {
    let owner = cache.session.authenticatedSession
    Task {
      guard owner == cache.session.authenticatedSession else { return }
      _ = await changePeople([.followedPeople]) { client in
        _ = try await client.createPersonNewsView(path: .init(username: name)).noContent
      }
    }
  }
}
