import Foundation
import ZoonkSchoolsAPI

/// What a teacher gave to practice, with what this student already answered.
struct SchoolPractice: Hashable, Sendable {
  let title: String
  var questions: [PracticeQuestion]
  /// Nil until they start.
  var workID: String?
  let signing: SignedPages?

  mutating func answer(_ id: String, _ feedback: SchoolFeedback) {
    guard let index = questions.firstIndex(where: { $0.itemId == id }) else { return }
    questions[index].answered = .init(blank: feedback.blank, isCorrect: feedback.isCorrect)
  }

  /// One that's done begins again when it's opened.
  mutating func startOver() {
    workID = nil
    for index in questions.indices { questions[index].answered = nil }
  }
}

/// The questions a translator may sign: a teacher's own words may name somebody.
struct SignedPages: Hashable, Sendable {
  let questionIDs: Set<String>
  let offer: SigningOffer

  init?(_ signed: SchoolSchemas.SignedQuestions?) {
    guard let signed, let offer = SigningOffer(signed.signing) else { return nil }
    questionIDs = Set(signed.questionIds)
    self.offer = offer
  }
}

/// How an answer went.
struct SchoolFeedback: QuestionFeedback, Hashable, Sendable, Decodable {
  let blank: Bool
  let correctAnswer: PracticeAnswer?
  let formattedAnswer: String?
  let explanation: String?
  let isCorrect: Bool
  let transcript: [PracticeTranscriptLine]?
  let workedSteps: [String]
}

struct SchoolPracticeAPI: PracticeAPI {
  let assignmentID: String
  let client: SchoolsClient
  let cache: SchoolCache
  /// Whoever opened the page.
  let owner: AuthenticatedSession?
  let shown: Resource<SchoolPractice>

  static func read(
    _ assignmentID: String, client: SchoolsClient, _ session: AuthenticatedSession?
  ) async throws -> SchoolPractice {
    let shown = try await client.ask(session) {
      try await $0.seePractice(body: .json(.init(assignmentId: assignmentID))).ok.body.json.data
    }
    let practice = try (shown?.value1).orNotFound()

    return SchoolPractice(
      title: practice.title,
      // Practice is only picked from what code can grade by itself.
      questions: try practice.questions
        .filter { $0.format != .essay && $0.format != .spoken }
        .map { try PracticeQuestion(school: $0) },
      workID: practice.workId, signing: SignedPages(practice.signed?.value1))
  }

  func start() async throws -> String {
    try await cache.changed(as: owner) { session in
      let workID = try await client.change(session) {
        try await $0.startPractice(
          headers: .init(idempotencyKey: $1), body: .json(.init(assignmentId: assignmentID))
        ).ok.body.json.data.workId
      }
      shown.note(as: session) { $0.workID = workID }
      return workID
    }
  }

  func answer(_ given: PracticeSubmission<PracticeAnswer>) async throws -> SchoolFeedback? {
    let answer: SchoolSchemas.QuestionAnswer = try PracticeJSON.recode(given.answer)

    return try await cache.changed(as: owner) { session in
      let feedback: SchoolFeedback? = try await client.change(session, key: given.submissionID) {
        try await $0.answerPractice(
          headers: .init(idempotencyKey: $1),
          body: .json(
            .init(
              answer: answer, durationMs: given.durationMs, questionId: given.questionID,
              submissionId: given.submissionID.uuidString.lowercased(), workId: given.workID))
        ).ok.body.json.data.feedback.map { try PracticeJSON.recode($0.value1) }
      }
      if let feedback { shown.note(as: session) { $0.answer(given.questionID, feedback) } }
      return feedback
    }
  }

  func finish(_ workID: String) async throws -> StudyMarks? {
    try await cache.changed(as: owner, invalidating: .ownWork) { session in
      let marks = try await client.change(session) {
        try await $0.finishPractice(
          headers: .init(idempotencyKey: $1), body: .json(.init(workId: workID))
        ).ok.body.json.data.finished.map {
          StudyMarks(right: $0.right, wrong: $0.wrong, waiting: $0.waiting)
        }
      }
      if marks != nil { shown.note(as: session) { $0.startOver() } }
      return marks
    }
  }
}

extension PracticeQuestion {
  /// A school's question as the shared pieces draw it: its id has another name, its source is a line
  /// of words, and one in a student's own words is typed like any other.
  init(school question: some Encodable) throws {
    guard case .object(var fields) = try PracticeJSON.recode(question, as: JSONValue.self) else {
      throw APIError.unavailable
    }

    fields["itemId"] = fields["questionId"]
    if case .string(let source)? = fields["citation"] {
      fields["citation"] = .object(["text": .string(source)])
    }
    if case .string(let format)? = fields["format"], ["essay", "spoken"].contains(format) {
      fields["format"] = .string("typed")
    }
    // Every answer a school's question can have says so once its results are out.
    if case .object(let answered)? = fields["answered"], answered["blank"] == nil {
      fields["answered"] = .object(answered.merging(["blank": .bool(false)]) { $1 })
    }

    self = try PracticeJSON.recode(JSONValue.object(fields))
  }
}
