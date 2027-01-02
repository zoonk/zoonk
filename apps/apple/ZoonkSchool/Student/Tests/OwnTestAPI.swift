import Foundation
import ZoonkSchoolsAPI

typealias TestToTake = SchoolSchemas.SeeTestToTakeOutput
typealias SchoolTest = OwnTest<PracticeQuestion, PracticeAnswer>
typealias SchoolTestRun = OwnTestRun<PracticeQuestion, PracticeAnswer>
typealias SchoolTestAnswers = TestAnswers<PracticeQuestion, PracticeAnswer>

extension TestAnswers: SchoolWaitingKind {
  func refusedWords(_ label: String) -> LocalizedStringResource {
    LocalizedStringResource(
      "An answer in \(label) couldn’t be saved.", table: "Study",
      comment: "The label is a test's title. Its time had ended when the answer arrived.")
  }
}

/// A test as the school last said it, and as its screen plays it.
struct TestRead: Equatable, Sendable {
  let shown: TestToTake
  let test: SchoolTest

  /// Throws where a question is about a picture this build can't draw, which nobody could answer.
  init(_ shown: TestToTake) throws {
    self.shown = shown
    test = SchoolTest(
      state: shown.state.here, title: shown.title, total: shown.questions,
      minutes: shown.minutes, isFirst: shown.isFirst, isLarge: shown.isLarge,
      isAgain: shown.isAgain, seesResults: shown.seesResults,
      open: try shown.open.map { open in
        SchoolTest.Open(
          workID: open.workId, questions: try open.questions.map(AskedOnTest.init),
          said: Dictionary(
            try open.questions.compactMap { asked in
              try asked.own.map { own in
                (
                  asked.questionId,
                  (
                    try PracticeJSON.recode(own, as: PracticeAnswer.self),
                    asked.saidAt.flatMap(Self.moment)
                  )
                )
              }
            }, uniquingKeysWith: { $1 }),
          endsAt: open.leftMs.map { shown.now.addingTimeInterval($0 / 1000) })
      })
  }

  /// The same with what was said since, and `left` of its time at `now`.
  func saying(_ answers: [String: PracticeAnswer], left: Duration?, at now: Date) throws -> TestRead
  {
    guard var open = shown.open else { return self }
    var shown = shown

    for index in open.questions.indices {
      open.questions[index].own = try answers[open.questions[index].questionId]
        .map { try PracticeJSON.recode($0) }
    }

    open.leftMs = left.map { $0 / .milliseconds(1) }
    shown.open = open
    shown.now = now
    return try TestRead(shown)
  }

  static func == (one: Self, other: Self) -> Bool { one.shown == other.shown }

  private static func moment(_ wire: String) -> Date? {
    (try? Date(wire, strategy: .iso8601.year().month().day().time(includingFractionalSeconds: true)))
      ?? (try? Date(wire, strategy: .iso8601))
  }
}

extension TestToTake.StatePayload {
  fileprivate var here: SchoolTest.State {
    switch self {
    case .open: .open
    case .early: .early
    case .done: .done
    case .closed, .unrecognized: .closed
    }
  }
}

extension AskedOnTest where Question == PracticeQuestion {
  fileprivate init(_ asked: SchoolSchemas.TestQuestion) throws {
    self.init(id: asked.questionId, question: try PracticeQuestion(school: asked))
  }
}

struct LiveOwnTestAPI: OwnTestAPI {
  let client: SchoolsClient
  let cache: SchoolCache
  /// Whoever opened the page.
  let owner: AuthenticatedSession?

  /// What a test says goes through the queue, whenever it gets there.
  static func answers(_ client: SchoolsClient) -> SchoolTestAnswers {
    SchoolTestAnswers { said, key, session in
      let answer: SchoolSchemas.AnswerTestInput.AnswerPayload? = try said.answer.map {
        try PracticeJSON.recode($0)
      }
      let heard = try await client.sendLate(session, key: key) {
        try await $0.answerTest(
          headers: .init(idempotencyKey: $1),
          body: .json(
            .init(
              answer: answer, at: said.at, durationMs: said.durationMs,
              questionId: said.questionID,
              submissionId: said.submissionID.uuidString.lowercased(), workId: said.workID))
        ).ok.body.json.data
      }

      return TestBeat(
        isOver: heard.isOver, endsAt: heard.leftMs.map { heard.now.addingTimeInterval($0 / 1000) },
        now: heard.now, after: .next(try heard.next.map { try AskedOnTest($0.value1) }))
    }
  }

  func beat(_ workID: String) async throws -> TestBeat<PracticeQuestion> {
    let heard = try await cache.changed(as: owner) { session in
      try await client.change(session) {
        try await $0.beatTest(
          headers: .init(idempotencyKey: $1), body: .json(.init(workId: workID))
        ).ok.body.json.data
      }
    }

    return TestBeat(
      isOver: heard.isOver, endsAt: heard.leftMs.map { heard.now.addingTimeInterval($0 / 1000) },
      now: heard.now)
  }

  func handIn(_ workID: String) async throws {
    try await cache.changed(as: owner, invalidating: .ownWork) { session in
      _ = try await client.change(session) {
        try await $0.handInTest(
          headers: .init(idempotencyKey: $1), body: .json(.init(workId: workID))
        ).ok
      }
    }
  }
}
