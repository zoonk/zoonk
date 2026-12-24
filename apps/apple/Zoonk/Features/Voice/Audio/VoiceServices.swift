import Foundation
import Observation

@MainActor
@Observable
final class VoiceServices {
  @ObservationIgnored let api: VoiceAPI
  @ObservationIgnored let liveCalls: LiveCallAPI
  @ObservationIgnored let cache: AppCache
  let player: SpeechPlayer
  @ObservationIgnored private var calls: [String: Resource<UnitCalls>] = [:]
  @ObservationIgnored private var histories: [String: Resource<CallHistory>] = [:]
  @ObservationIgnored private var speakingPapers:
    [String: Resource<Components.Schemas.SpeakingPaper>] =
      [:]
  @ObservationIgnored private var conversations: [String: Resource<LanguageConversation>] = [:]

  init(clients: APIClientFactory, cache: AppCache) {
    let api = VoiceAPI(clients: clients)
    self.api = api
    liveCalls = LiveCallAPI(clients: clients)
    self.cache = cache
    let apiURL = clients.serverURL
    player = SpeechPlayer(
      clips: SpeechClips(
        token: { [session = cache.session] in session.authenticatedSession?.bearerToken },
        clip: { try await api.speechClip(text: $0, language: $1, personal: $2, token: $3) }),
      files: VoiceFileCache(
        apiURL: apiURL,
        prepare: { ClientVersion.live.naming($0, to: apiURL) },
        heard: { ClientVersion.live.heard($0, of: $1, to: apiURL) }))
  }

  /// What was heard changes `domains` only once it's graded.
  func grade<Value: Sendable>(
    invalidating domains: Set<DataDomain> = [],
    onNotFound: (@MainActor () -> Void)? = nil,
    _ request: (String) async throws -> Refusable<Value>
  ) async -> GradeOutcome<Value> {
    switch await cache.mutate({ try await request($0.bearerToken) }) {
    case .done(.done(let value)):
      cache.invalidate(domains)
      return .graded(value)
    case .done(.refused(let refusal)):
      if refusal.isNoSpeech {
        return .noSpeech
      }

      if refusal.isMissedStart {
        return .missedStart
      }

      return refusal.limit.map(GradeOutcome.limit) ?? .failed
    case .failed(.notFound):
      guard let onNotFound else { return .failed }
      onNotFound()
      return .obsolete
    case .failed:
      return .failed
    case .obsolete:
      return .obsolete
    }
  }

  func unitCalls(goalId: String) -> Resource<UnitCalls> {
    if let value = calls[goalId] { return value }
    let resource: Resource<UnitCalls> = cache.resource(
      audience: .signedIn,
      domains: [.goals, .userProgress, .allowance, .userSubscription, .learningProfile]
    ) { [liveCalls] session in
      guard let session else { return nil }
      return try await liveCalls.unitCalls(goalId: goalId, token: session.bearerToken)
    }
    calls[goalId] = resource
    return resource
  }

  func callHistory(goalId: String) -> Resource<CallHistory> {
    if let value = histories[goalId] { return value }
    let resource: Resource<CallHistory> = cache.resource(
      audience: .signedIn, domains: [.userProgress, .userSubscription]
    ) { [liveCalls] session in
      guard let session else { return nil }
      return try await liveCalls.history(goalId: goalId, token: session.bearerToken)
    }
    histories[goalId] = resource
    return resource
  }

  func moreCalls(goalId: String) async -> Bool {
    let resource = callHistory(goalId: goalId)
    let revision = resource.revision
    guard let cursor = resource.value?.nextCursor else { return true }
    let result = await cache.mutate { [liveCalls] identity in
      try await liveCalls.history(goalId: goalId, cursor: cursor, token: identity.bearerToken)
    }
    guard resource.revision == revision else { return true }
    switch result {
    case .done(let page):
      resource.update { .init(items: $0.items + page.items, nextCursor: page.nextCursor) }
      return true
    case .failed: return false
    case .obsolete: return true
    }
  }

  func callPage(_ source: CallSource) -> Resource<CallPage> {
    cache.resource(
      audience: .signedIn, domains: [.goals, .userSubscription, .learningProfile, .allowance]
    ) { [liveCalls] session in
      guard let session else { return nil }
      return try await liveCalls.page(source, token: session.bearerToken)
    }
  }

  func speakingPaper(goalId: String) -> Resource<Components.Schemas.SpeakingPaper> {
    if let paper = speakingPapers[goalId] {
      return paper
    }

    let paper = cache.resource(audience: .signedIn, domains: [.userProgress, .userSubscription]) {
      [api] session -> Components.Schemas.SpeakingPaper? in
      guard let session else {
        return nil
      }

      return try await api.speakingPaper(goalId: goalId, token: session.bearerToken)
    }

    speakingPapers[goalId] = paper
    return paper
  }

  func conversation(id: String) -> Resource<LanguageConversation> {
    if let conversation = conversations[id] {
      return conversation
    }

    let conversation = cache.resource(
      audience: .signedIn, domains: [.learnerModel, .userProgress, .userSubscription]
    ) { [liveCalls] session -> LanguageConversation? in
      guard let session else {
        return nil
      }

      return try await liveCalls.conversation(id: id, token: session.bearerToken)
    }

    conversations[id] = conversation
    return conversation
  }

  /// A new read each time, which the call's screen keeps while it's open: as main reads the call on
  /// every visit, a call opened again never acts on what the last visit read, such as earlier
  /// blocks that are done by now or a load that failed.
  func checkpointCall(blockId: String) -> Resource<LanguageCheckpointCall> {
    cache.resource(
      audience: .signedIn, domains: [.userProgress, .userSession, .userSubscription]
    ) { [liveCalls] session -> LanguageCheckpointCall? in
      guard let session else {
        return nil
      }

      return try await liveCalls.checkpointCall(blockId: blockId, token: session.bearerToken)
    }
  }
}

extension VoiceServices {
  func gradeSpokenStep(
    stepId: String,
    studySessionId: String?,
    recording: VoiceRecording,
    mistake: SpokenMistakeTarget? = nil,
    sayItBlockId: String? = nil
  ) async -> GradeOutcome<Components.Schemas.SpokenAnswerGrade> {
    await grade(
      invalidating: [.learnerModel, .userProgress, .userSession], onNotFound: mistake?.onStale
    ) { [api] token in
      try await api.answerSpokenStep(
        stepId: stepId, studySessionId: studySessionId, recording: recording, token: token,
        mistake: mistake, sayItBlockId: sayItBlockId)
    }
  }
}

extension VoiceServices {
  /// The dispute changes what the grade would have written; the recording changes nothing a
  /// screen shows.
  var spokenTakeRequests: SpokenTakeDispute.Requests {
    SpokenTakeDispute.Requests(
      dispute: { [api, cache] takeId in
        await cache.mutate(
          invalidating: [.learnerModel, .userProgress, .userSession], wrote: \.isDisputed
        ) { identity in
          try await api.disputeSpokenTake(takeId: takeId, token: identity.bearerToken)
        }
      },
      send: { [api, cache] takeId, audio in
        await cache.mutate { identity in
          try await api.shareSpokenTakeRecording(
            takeId: takeId, audio: audio, token: identity.bearerToken)
        }
      })
  }

  func spokenTakeDispute(id: String?, audio: Data) -> SpokenTakeDispute? {
    id.map { SpokenTakeDispute(takeId: $0, audio: audio, requests: spokenTakeRequests) }
  }
}
