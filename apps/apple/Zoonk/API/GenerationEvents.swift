import Foundation
import OpenAPIRuntime
import Synchronization

struct GenerationEvent: Decodable, Hashable, Sendable {
  let at: Date?
  let entityID: String?
  let lessonID: String?
  let lessonTitle: String?
  /// How long lesson 1 takes, on `writeFirstLesson`.
  let lessonMinutes: Int?
  let reason: String?
  let skillName: String?
  let status: String
  let step: String
  /// This device's clock minus the server's, from the `Date` of the stream connection that brought
  /// the event: the step's `at` on this device is `at` plus this.
  var clockOffset: TimeInterval?

  private enum CodingKeys: String, CodingKey {
    case at
    case entityID = "entityId"
    case lessonID = "lessonId"
    case lessonTitle
    case lessonMinutes
    case reason
    case skillName
    case status
    case step
  }

  init(
    at: Date? = nil, entityID: String? = nil, lessonID: String? = nil, lessonTitle: String? = nil,
    lessonMinutes: Int? = nil, reason: String? = nil, skillName: String? = nil, status: String,
    step: String, clockOffset: TimeInterval? = nil
  ) {
    self.at = at
    self.entityID = entityID
    self.lessonID = lessonID
    self.lessonTitle = lessonTitle
    self.lessonMinutes = lessonMinutes
    self.reason = reason
    self.skillName = skillName
    self.status = status
    self.step = step
    self.clockOffset = clockOffset
  }

  init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    at = try container.decodeIfPresent(Int.self, forKey: .at).map(dateFromEpochMilliseconds)
    entityID = try container.decodeIfPresent(String.self, forKey: .entityID)
    lessonID = try container.decodeIfPresent(String.self, forKey: .lessonID)
    lessonTitle = try container.decodeIfPresent(String.self, forKey: .lessonTitle)
    lessonMinutes = try container.decodeIfPresent(Int.self, forKey: .lessonMinutes)
    reason = try container.decodeIfPresent(String.self, forKey: .reason)
    skillName = try container.decodeIfPresent(String.self, forKey: .skillName)
    status = try container.decode(String.self, forKey: .status)
    step = try container.decode(String.self, forKey: .step)
  }
}

enum GenerationStatus: Sendable {
  case working
  case completed
  /// Failed or cancelled: its content won't come without starting it again.
  case stopped
  /// A status this version doesn't know.
  case unrecognized
}

/// The run reported an error, or reads failed or cancelled.
struct GenerationStopped: Error {
  /// A run that stopped, or one the API can't find, won't come back by reconnecting: its way on is
  /// starting it again.
  static func endsRun(_ error: any Error) -> Bool {
    error is GenerationStopped || error as? APIError == .notFound
  }
}

/// A request whose content isn't written yet answers with the run writing it (`ContentWriting`).
enum Written<Value: Sendable>: Sendable {
  case done(Value)
  case writing(generationID: String)
}

extension APIClientFactory {
  /// A run's stream ends with its last event: one of these when it's ready, an error, or a join
  /// naming the run already doing the same work.
  private static let readySteps: Set<String> = [
    "callReady", "challengeQuestionsReady", "explanationReady", "goalReady", "lessonReady",
    "levelTestBankReady", "mockPaperReady", "ready", "signUpRequired",
    "testOutQuestionsReady", "understandingReady", "writeWritingPrompt",
  ]

  private static let joinSteps: Set<String> = [
    "joinChallengeQuestions", "joinLevelTestBank", "joinRunningCall",
    "joinRunningExplanation", "joinRunningGoal", "joinRunningLesson",
    "joinRunningUnderstanding", "joinTestOutQuestions",
  ]

  private struct GoalProgress {
    var ready = false
    var writingLesson = false

    mutating func record(_ event: GenerationEvent) {
      switch (event.step, event.status) {
      case ("writeFirstLesson", "started"): writingLesson = true
      case ("firstLessonReady", "completed"): writingLesson = false
      case ("goalReady", "completed"): ready = true
      default: break
      }
    }
  }

  private enum StreamEnd {
    case ready
    case stopped
    case joined(String)
    /// Without its last event, as when a function times out: the run's status says what's next.
    case closed(GenerationStatus)
  }

  /// Follows a run to its end, so a closed stream never reads as a failure while the run works:
  /// it finishes after the ready event, throws `GenerationStopped` on an error, and moves to the
  /// run a join names. A stream that closes without its last event reopens after the last event
  /// received: after a moment while the run works, and once more at once after it ended, for the
  /// events it wrote just before. A dropped connection resumes the same way. A run that stops
  /// without saying so may leave its stream open (vercel/workflow#964), so its status is read
  /// every `stopCheck` too. A dropped connection waits `backoff` for each drop in a row before it
  /// resumes, and a stream that closed while its run works waits 1.5 times it.
  func generationEvents(
    id: String,
    token: String?,
    namespace: String? = nil,
    stopCheck: Duration = .seconds(120),
    backoff: Duration = .seconds(1)
  ) -> AsyncThrowingStream<GenerationEvent, Error> {
    AsyncThrowingStream { continuation in
      let task = Task {
        do {
          try await follow(
            id, token: token, namespace: namespace, stopCheck: stopCheck, backoff: backoff,
            continuation)
          continuation.finish()
        } catch {
          continuation.finish(throwing: error)
        }
      }

      continuation.onTermination = { _ in task.cancel() }
    }
  }

  /// Returns once the run wrote what it was for: at its ready step, or when its stream ends on a run
  /// whose status says completed, as it does once its events expire days after it ended. Throws
  /// when the run failed.
  func waitUntilWritten(id: String, token: String?) async throws {
    for try await _ in generationEvents(id: id, token: token) {}
  }

  /// Sends the request again once the run writing what it needs ends. A run that fails, or a
  /// second run right after it, fails the request: sending it again would only loop.
  func sendOnceWritten<Value: Sendable>(
    token: String?,
    whileWriting: @MainActor () -> Void,
    _ send: () async throws -> Written<Value>
  ) async throws -> Value {
    switch try await send() {
    case .done(let value):
      return value
    case .writing(let run):
      await whileWriting()

      for try await _ in generationEvents(id: run, token: token) {}

      guard case .done(let value) = try await send() else {
        throw APIError.unavailable
      }

      return value
    }
  }

  private func follow(
    _ id: String,
    token: String?,
    namespace: String?,
    stopCheck: Duration,
    backoff: Duration,
    _ continuation: AsyncThrowingStream<GenerationEvent, Error>.Continuation
  ) async throws {
    var run = id
    var received = 0
    var goal = GoalProgress()
    var dropsWithoutEvents = 0
    /// Once a status read the run ended, the next connection reads its stream to the end.
    var runEnded = false
    var watch = watchForStop(of: run, token: token, every: stopCheck, continuation)
    defer { watch.cancel() }

    while true {
      let before = received
      let end: StreamEnd

      do {
        end = try await read(
          run, token: token, namespace: namespace, received: &received, goal: &goal, continuation)
      } catch {
        let error = apiError(from: error)

        if received > before {
          dropsWithoutEvents = 0
        }

        guard error as? APIError == .network, dropsWithoutEvents < 3 else {
          throw error
        }

        dropsWithoutEvents += 1
        try await Task.sleep(for: backoff * dropsWithoutEvents)
        continue
      }

      dropsWithoutEvents = 0

      switch end {
      case .ready:
        return
      case .stopped:
        throw GenerationStopped()
      case .closed(.completed) where runEnded:
        return
      case .closed(.stopped) where runEnded:
        throw GenerationStopped()
      case .joined(let joined):
        run = joined
        received = 0
        goal = GoalProgress()
        runEnded = false
        watch.cancel()
        watch = watchForStop(of: run, token: token, every: stopCheck, continuation)
      // The API closes the stream of a run it no longer counts as working at once, so one that
      // brings nothing more has ended.
      case .closed(.unrecognized) where received == before:
        throw GenerationStopped()
      case .closed(.working), .closed(.unrecognized):
        try await Task.sleep(for: backoff * 1.5)
      case .closed:
        runEnded = true
      }
    }
  }

  /// One connection to `run`'s stream, from the events already `received` on.
  private func read(
    _ run: String,
    token: String?,
    namespace: String?,
    received: inout Int,
    goal: inout GoalProgress,
    _ continuation: AsyncThrowingStream<GenerationEvent, Error>.Continuation
  ) async throws -> StreamEnd {
    let (events, clockOffset) = try await openGenerationEvents(
      id: run, token: token, namespace: namespace, startIndex: received)

    for try await var event in events {
      received += 1
      event.clockOffset = clockOffset

      if event.status == "error" || event.step == "workflowError" {
        return .stopped
      }

      if Self.joinSteps.contains(event.step), let joined = event.entityID, joined != run {
        return .joined(joined)
      }

      goal.record(event)
      continuation.yield(event)

      if goal.ready && !goal.writingLesson {
        return .ready
      }
      if Self.readySteps.contains(event.step), event.status == "completed",
        !(event.step == "goalReady" && goal.writingLesson)
      {
        return .ready
      }
    }

    // A cancelled iteration ends like a closed stream.
    try Task.checkCancellation()
    if goal.ready { return .ready }
    return .closed(try await generationStatus(id: run, token: token))
  }

  private func watchForStop(
    of run: String,
    token: String?,
    every interval: Duration,
    _ continuation: AsyncThrowingStream<GenerationEvent, Error>.Continuation
  ) -> Task<Void, Never> {
    Task {
      while (try? await Task.sleep(for: interval)) != nil {
        if (try? await generationStatus(id: run, token: token)) == .stopped {
          continuation.finish(throwing: GenerationStopped())
          return
        }
      }
    }
  }

  func generationStatus(id: String, token: String?) async throws -> GenerationStatus {
    let output = try await perform(token: token) { client in
      try await client.getGeneration(path: .init(generationId: id))
    }

    switch output {
    case .ok(let response):
      switch try response.body.json.status {
      case .pending, .running: return .working
      case .completed: return .completed
      case .failed, .cancelled: return .stopped
      case .unrecognized: return .unrecognized
      }
    case .notFound:
      throw APIError.notFound
    default:
      throw APIError.unavailable
    }
  }

  /// The connection's events, and this device's clock minus the server's, from the response's
  /// `Date` as web takes it: a replay brings old steps, so their times can't tell the clocks apart.
  private func openGenerationEvents(
    id: String,
    token: String?,
    namespace: String?,
    startIndex: Int
  ) async throws -> (some AsyncSequence<GenerationEvent, any Error>, TimeInterval?) {
    let clockOffset = Mutex<TimeInterval?>(nil)
    let output = try await makeStreamingClient(
      token: token, serverClock: { offset in clockOffset.withLock { $0 = offset } }
    ).streamGenerationEvents(
      path: .init(generationId: id),
      query: .init(namespace: namespace, startIndex: startIndex))

    switch output {
    case .ok(let response):
      let events = try response.body.textEventStream
        .asDecodedServerSentEventsWithJSONData(of: GenerationEvent.self)
        .compactMap { $0.data }
      return (events, clockOffset.withLock { $0 })
    case .notFound:
      throw APIError.notFound
    // 503: the run's state couldn't be read this time, so the stream resumes.
    case .serviceUnavailable:
      throw APIError.network
    case .badRequest, .internalServerError, .undocumented:
      throw APIError.unavailable
    }
  }
}
