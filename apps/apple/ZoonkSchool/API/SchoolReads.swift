import ZoonkSchoolsAPI

/// One read for each thing of a kind, such as each class, made as a screen first asks for it.
@MainActor
final class SchoolReads<Key: Hashable, Value: Equatable & Sendable> {
  private let make: (Key) -> Resource<Value>
  private(set) var all: [Key: Resource<Value>] = [:]

  init(
    _ client: SchoolsClient, _ cache: some SchoolCaching, domains: Set<DataDomain>,
    maxAge: Duration = .seconds(5 * 60),
    _ operation: @escaping (ZoonkSchoolsAPI.Client, Key) async throws -> Value?
  ) {
    make = { key in
      cache.resource(
        audience: .signedIn, domains: domains, maxAge: maxAge, isEmpty: { _ in false },
        fetch: { session in
          try await client.ask(session) { try await operation($0, key) }
        })
    }
  }

  subscript(key: Key) -> Resource<Value> {
    if let resource = all[key] { return resource }
    let resource = make(key)
    all[key] = resource
    return resource
  }
}
