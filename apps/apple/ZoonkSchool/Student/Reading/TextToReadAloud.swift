import Foundation
import OpenAPIRuntime
import ZoonkSchoolsAPI

/// A text a teacher gave to read aloud, with how it went the last time.
struct TextToReadAloud: Hashable, Sendable {
  let title: String
  let author: String?
  let language: String
  let paragraphs: [[ReadWord]]
  /// Whether the school and the family let a device listen.
  let canListen: Bool
  /// This one, such as `2026-12`.
  let thisMonth: String
  let months: [ReadingMonth]
  /// Nil until they've read it.
  var result: ReadingResult?

  var words: Int { paragraphs.reduce(0) { $0 + $1.count } }

  @MainActor
  static func read(
    _ assignmentID: String, client: SchoolsClient, _ session: AuthenticatedSession?
  ) async throws -> TextToReadAloud {
    let seen = try await client.ask(session) {
      try await $0.seeReadAloud(body: .json(.init(assignmentId: assignmentID))).ok.body.json.data
    }
    let text = try (seen?.value1).orNotFound()

    return TextToReadAloud(
      title: text.title, author: text.author, language: text.language,
      paragraphs: ReadWord.paragraphs(of: text.text),
      canListen: text.canListen && text.isYearOpen, thisMonth: text.thisMonth,
      months: text.months.map { ReadingMonth(month: $0.month, pace: $0.pace) },
      result: text.isDone
        ? text.result.map { ReadingResult(hardWords: $0.hardWords, pace: $0.pace) } : nil)
  }
}

struct LiveReadingAPI: ReadingAPI {
  let assignmentID: String
  let client: SchoolsClient
  let cache: SchoolCache
  /// Whoever opened the page.
  let owner: AuthenticatedSession?
  let shown: Resource<TextToReadAloud>

  func start() async throws -> ReadingTry {
    try await cache.changed(as: owner) { session in
      let started = try await client.change(session) {
        try await $0.startReading(
          headers: .init(idempotencyKey: $1), body: .json(.init(assignmentId: assignmentID))
        ).ok.body.json.data
      }
      return ReadingTry(attemptID: started.attemptId, workID: started.workId)
    }
  }

  func hear(_ voice: Data, number: Int, in reading: ReadingTry) async throws -> Int {
    try await cache.changed(as: owner) { session in
      try await client.change(session) { client, _ in
        try await client.sendPieceOfVoice(
          body: .multipartForm([
            .input(
              .init(
                payload: .init(
                  body: .init(
                    attemptId: reading.attemptID, number: number, workId: reading.workID)))),
            .file(.init(payload: .init(body: .init(voice)), filename: "piece.wav")),
          ])
        ).ok.body.json.data.at
      }
    }
  }

  func finish(_ reading: ReadingTry) async throws -> ReadingResult {
    try await cache.changed(as: owner, invalidating: .ownWork) { session in
      let finished = try await client.change(session) {
        try await $0.finishReading(
          headers: .init(idempotencyKey: $1),
          body: .json(.init(attemptId: reading.attemptID, workId: reading.workID))
        ).ok.body.json.data
      }
      let result = ReadingResult(hardWords: finished.hardWords, pace: finished.pace)
      shown.note(as: session) { $0.result = result }
      return result
    }
  }
}
