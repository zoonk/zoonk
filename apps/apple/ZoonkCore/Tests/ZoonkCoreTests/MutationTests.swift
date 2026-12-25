import XCTest

@testable import ZoonkCore

@MainActor
final class MutationTests: XCTestCase {
  func testAWriteForTheCurrentSessionIsDoneAndInvalidatesWhatItChanged() async {
    let cache = AppCache(session: .preview(account: .testFixture))
    var requests = 0
    let memory: Resource<Int> = cache.resource(audience: .signedIn, domains: [.memory]) { _ in
      requests += 1
      return requests
    }
    await memory.load()

    let result = await cache.mutate(invalidating: [.memory]) { identity in identity.bearerToken }
    await memory.load()

    XCTAssertEqual(result.value, "preview-session")
    XCTAssertEqual(memory.state, .loaded(2), "The changed domain is read again")
  }

  func testAFailureForTheCurrentSessionIsReported() async {
    let cache = AppCache(session: .preview(account: .testFixture))

    let result: MutationResult<Int> = await cache.mutate { _ in throw APIError.network }

    XCTAssertEqual(result.failure, .network)
  }

  func testUnauthorizedSignsThatSessionOutAndIsObsolete() async {
    let session = SessionStore.preview(account: .testFixture)
    let cache = AppCache(session: session)

    let result: MutationResult<Int> = await cache.mutate { _ in throw APIError.unauthorized }

    XCTAssertTrue(result.isObsolete)
    XCTAssertNil(session.account)
  }

  func testAResultForAnEndedSessionIsObsoleteNotAFailure() async throws {
    let session = SessionStore.preview(account: .testFixture)
    let cache = AppCache(session: session)

    let result: MutationResult<Int> = await cache.mutate { identity in
      await session.expire(identity)
      throw APIError.network
    }

    XCTAssertTrue(result.isObsolete)
  }

  func testACancelledTaskWhoseWriteStillReturnsIsObsoleteAndReadsWhatItChangedAgain() async {
    let cache = AppCache(session: .preview(account: .testFixture))
    var requests = 0
    let memory: Resource<Int> = cache.resource(audience: .signedIn, domains: [.memory]) { _ in
      requests += 1
      return requests
    }
    await memory.load()
    let gate = WriteGate()

    let task = Task {
      await cache.mutate(invalidating: [.memory]) { _ in
        await gate.wait()
        return 1
      }
    }
    await gate.waitUntilStarted()
    task.cancel()
    gate.open()
    let result = await task.value
    await memory.load()

    XCTAssertTrue(result.isObsolete)
    XCTAssertEqual(
      memory.state, .loaded(2), "The server may have made the change, so the domain reads again")
  }

  func testACancelledTaskWhoseWriteFailsReadsWhatItChangedAgain() async {
    let cache = AppCache(session: .preview(account: .testFixture))
    var requests = 0
    let memory: Resource<Int> = cache.resource(audience: .signedIn, domains: [.memory]) { _ in
      requests += 1
      return requests
    }
    await memory.load()
    let gate = WriteGate()

    let task = Task {
      await cache.mutate(invalidating: [.memory]) { _ -> Int in
        await gate.wait()
        throw APIError.network
      }
    }
    await gate.waitUntilStarted()
    task.cancel()
    gate.open()
    let result = await task.value
    await memory.load()

    XCTAssertTrue(result.isObsolete)
    XCTAssertEqual(memory.state, .loaded(2), "A request cut off once sent may still have landed")
  }

  func testACancelledWriteOfASessionThatEndedInvalidatesNothing() async {
    let session = SessionStore.preview(account: .testFixture)
    let cache = AppCache(session: session)
    var requests = 0
    let shared: Resource<Int> = cache.resource(audience: .everyone, domains: [.memory]) { _ in
      requests += 1
      return requests
    }
    await shared.load()
    let gate = WriteGate()

    let task = Task {
      await cache.mutate(invalidating: [.memory]) { _ in
        await gate.wait()
        return 1
      }
    }
    await gate.waitUntilStarted()
    if let identity = session.authenticatedSession {
      await session.expire(identity)
    }
    task.cancel()
    gate.open()
    let result = await task.value
    await shared.load()

    XCTAssertTrue(result.isObsolete)
    XCTAssertEqual(shared.state, .loaded(1), "An old session never changes what another reads")
  }
}

/// Not cancellation-aware, like a URL request that's already sent.
@MainActor
private final class WriteGate {
  private let started = TestGate()
  private let released = TestGate()

  func wait(file: StaticString = #filePath, line: UInt = #line) async {
    started.open()
    await released.wait(file: file, line: line)
  }

  func waitUntilStarted(file: StaticString = #filePath, line: UInt = #line) async {
    await started.wait(file: file, line: line)
  }

  func open() {
    released.open()
  }
}

extension MutationResult {
  fileprivate var value: Value? {
    if case .done(let value) = self { value } else { nil }
  }

  fileprivate var failure: APIError? {
    if case .failed(let error) = self { error } else { nil }
  }

  fileprivate var isObsolete: Bool {
    if case .obsolete = self { true } else { false }
  }
}
