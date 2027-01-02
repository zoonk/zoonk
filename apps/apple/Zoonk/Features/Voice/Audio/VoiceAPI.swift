import Foundation
import HTTPTypes
import OpenAPIRuntime

/// Refusals the screens explain come back as `VoiceRefusal`; every other failure is an `APIError`.
struct VoiceAPI: Sendable {
  private let clients: APIClientFactory

  init(clients: APIClientFactory) {
    self.clients = clients
  }

  func answerSpokenStep(
    stepId: String,
    studySessionId: String?,
    recording: VoiceRecording,
    token: String,
    openedRunId: String? = nil,
    usedHelp: Bool? = nil,
    mistake: SpokenMistakeTarget? = nil,
    blockId: String? = nil
  ) async throws -> Refusable<Components.Schemas.SpokenAnswerGrade> {
    try await clients.perform(token: token) { client in
      var parts: [Components.Schemas.SpokenAnswerRequest] = [
        .attemptId(
          .init(payload: .init(body: HTTPBody(mistake?.attemptId ?? recording.attemptId)))),
        .durationMs(.init(payload: .init(body: HTTPBody(String(recording.durationMs))))),
        .timeZone(.init(payload: .init(body: HTTPBody(TimeZone.current.identifier)))),
        .audio(.init(payload: .init(body: HTTPBody(recording.audio)), filename: "answer.m4a")),
      ]

      if let studySessionId {
        parts.insert(.studySessionId(.init(payload: .init(body: HTTPBody(studySessionId)))), at: 0)
      }

      if let micStartupMs = recording.micStartupMs {
        parts.append(.micStartupMs(.init(payload: .init(body: HTTPBody(String(micStartupMs))))))
      }

      if let openedRunId {
        parts.append(.runId(.init(payload: .init(body: HTTPBody(openedRunId)))))
      }

      if let usedHelp {
        parts.append(.usedHelp(.init(payload: .init(body: HTTPBody(String(usedHelp))))))
      }

      if let mistake {
        let run = mistake.run
        parts.append(.mistakeId(.init(payload: .init(body: HTTPBody(mistake.mistakeId)))))
        parts.append(.roundId(.init(payload: .init(body: HTTPBody(run.roundId)))))
        if let skillId = run.skillId {
          parts.append(.skillId(.init(payload: .init(body: HTTPBody(skillId)))))
        }
        parts.append(
          .answerIds(
            .init(payload: .init(body: HTTPBody(try JSONEncoder().encode(run.answerIds))))))
        if let duration = mistake.practiceDurationMs {
          parts.append(
            .practiceDurationMs(
              .init(payload: .init(body: HTTPBody(String(min(duration, 3_600_000)))))))
        }
        if let goalId = run.goalId {
          parts.append(.goalId(.init(payload: .init(body: HTTPBody(goalId)))))
        }
        if let blockId = run.blockId {
          parts.append(.blockId(.init(payload: .init(body: HTTPBody(blockId)))))
        }
        if let mockId = run.mockId {
          parts.append(.mockId(.init(payload: .init(body: HTTPBody(mockId)))))
        }
      }

      // A question of a block played on its lesson screen.
      if mistake == nil, let blockId {
        parts.append(.blockId(.init(payload: .init(body: HTTPBody(blockId)))))
      }

      let output = try await client.createSpokenAnswer(
        path: .init(stepId: stepId), body: .multipartForm(.init(parts)))

      switch output {
      case .ok(let response):
        return .done(try response.body.json)
      case .unauthorized:
        throw APIError.unauthorized
      case .notFound:
        throw APIError.notFound
      case .code402(let response):
        return .refused(voiceRefusal(status: 402, error: try? response.body.json))
      case .forbidden(let response):
        return .refused(voiceRefusal(status: 403, error: try? response.body.json))
      case .unprocessableContent(let response):
        return .refused(voiceRefusal(status: 422, error: try? response.body.json))
      case .tooManyRequests(let response):
        return .refused(voiceRefusal(status: 429, error: try? response.body.json))
      case .badRequest, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  func answerPronunciation(
    reviewId: String,
    goalId: String,
    roundId: String,
    recording: VoiceRecording,
    token: String
  ) async throws -> Refusable<Components.Schemas.PronunciationAnswerGrade> {
    try await clients.perform(token: token) { client in
      var parts: [Components.Schemas.PronunciationAnswerRequest] = [
        .attemptId(.init(payload: .init(body: HTTPBody(recording.attemptId)))),
        .durationMs(.init(payload: .init(body: HTTPBody(String(recording.durationMs))))),
        .goalId(.init(payload: .init(body: HTTPBody(goalId)))),
        .roundId(.init(payload: .init(body: HTTPBody(roundId)))),
        .timeZone(.init(payload: .init(body: HTTPBody(TimeZone.current.identifier)))),
        .audio(.init(payload: .init(body: HTTPBody(recording.audio)), filename: "answer.m4a")),
      ]

      if let micStartupMs = recording.micStartupMs {
        parts.append(.micStartupMs(.init(payload: .init(body: HTTPBody(String(micStartupMs))))))
      }

      let output = try await client.answerPronunciationReview(
        path: .init(reviewId: reviewId), body: .multipartForm(.init(parts)))

      switch output {
      case .ok(let response):
        return .done(try response.body.json)
      case .unauthorized:
        throw APIError.unauthorized
      case .notFound:
        throw APIError.notFound
      case .code402(let response):
        return .refused(voiceRefusal(status: 402, error: try? response.body.json))
      case .forbidden(let response):
        return .refused(voiceRefusal(status: 403, error: try? response.body.json))
      case .unprocessableContent(let response):
        return .refused(voiceRefusal(status: 422, error: try? response.body.json))
      case .tooManyRequests(let response):
        return .refused(voiceRefusal(status: 429, error: try? response.body.json))
      case .badRequest, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  /// "I said it right". A take that already counted, or that the server no longer has (404), keeps
  /// its verdict.
  func disputeSpokenTake(takeId: String, token: String) async throws -> SpokenTakeDispute.Answer {
    try await clients.perform(token: token) { client in
      switch try await client.disputeSpokenTake(path: .init(takeId: takeId)) {
      case .ok(let response):
        let answer = try response.body.json
        return SpokenTakeDispute.Answer(
          isDisputed: answer.status == .disputed, wantsRecording: answer.recording == .wanted)
      case .notFound:
        return SpokenTakeDispute.Answer(isDisputed: false, wantsRecording: false)
      case .unauthorized:
        throw APIError.unauthorized
      case .badRequest, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  /// The disputed take's own bytes, sent only on the learner's yes. False when the server didn't
  /// keep it (`notWanted`).
  func shareSpokenTakeRecording(takeId: String, audio: Data, token: String) async throws -> Bool {
    try await clients.perform(token: token) { client in
      let output = try await client.shareSpokenTakeRecording(
        path: .init(takeId: takeId),
        body: .multipartForm(
          [.audio(.init(payload: .init(body: HTTPBody(audio)), filename: "answer.m4a"))]))

      switch output {
      case .ok(let response):
        return try response.body.json.status == .stored
      case .unauthorized:
        throw APIError.unauthorized
      case .notFound:
        throw APIError.notFound
      case .badRequest, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  /// Only ever on a learner's tap. A clip still `checking` may be replaced by a new voicing.
  func speechClip(
    line: SpokenLine,
    personal: Bool,
    token: String
  ) async throws -> (url: URL, checking: Bool) {
    try await clients.perform(token: token) { client in
      let output = try await client.requestSpeechClip(
        body: .json(
          .init(
            language: line.language, personal: personal, romanization: line.romanization,
            text: line.text)))

      switch output {
      case .ok(let response):
        let clip = try response.body.json

        guard let url = URL(string: clip.url) else {
          throw APIError.unavailable
        }

        return (url: url, checking: clip.checking)
      case .unauthorized:
        throw APIError.unauthorized
      case .code402(let response):
        throw voiceRefusal(status: 402, error: try? response.body.json)
      case .forbidden(let response):
        throw voiceRefusal(status: 403, error: try? response.body.json)
      case .tooManyRequests(let response):
        throw voiceRefusal(status: 429, error: try? response.body.json)
      case .badRequest, .internalServerError, .serviceUnavailable, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  func pronunciationReviews(
    goalId: String,
    token: String
  ) async throws -> Components.Schemas.PronunciationReviews {
    try await clients.perform(token: token) { client in
      switch try await client.listPronunciationReviews(path: .init(goalId: goalId)) {
      case .ok(let response):
        return try response.body.json
      case .unauthorized:
        throw APIError.unauthorized
      case .notFound, .unprocessableContent:
        throw APIError.notFound
      case .badRequest, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  func completePronunciationRound(
    roundId: String,
    goalId: String,
    token: String
  ) async throws -> Components.Schemas.PronunciationRoundResult {
    try await clients.perform(token: token) { client in
      let output = try await client.completePronunciationRound(
        path: .init(roundId: roundId),
        body: .json(.init(goalId: goalId, timeZone: TimeZone.current.identifier)))

      switch output {
      case .ok(let response):
        return try response.body.json
      case .unauthorized:
        throw APIError.unauthorized
      case .notFound:
        throw APIError.notFound
      case .badRequest, .unprocessableContent, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  /// Nil for a non-language goal, which opens its exam instead.
  func speakingPaper(goalId: String, token: String) async throws -> Components.Schemas
    .SpeakingPaper?
  {
    try await clients.perform(token: token) { client in
      switch try await client.getSpeakingPaper(path: .init(goalId: goalId)) {
      case .ok(let response):
        return try response.body.json
      case .unauthorized:
        throw APIError.unauthorized
      case .notFound:
        throw APIError.notFound
      case .unprocessableContent(let response):
        guard (try? response.body.json.error.code) == "NOT_LANGUAGE" else {
          throw APIError.unavailable
        }
        return nil
      case .badRequest, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }
}
