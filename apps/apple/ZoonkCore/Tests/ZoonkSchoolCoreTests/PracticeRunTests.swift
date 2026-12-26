import Foundation
import Testing
import ZoonkCore
import ZoonkSchoolCore

@MainActor
struct PracticeRunTests {
  private let api = FakePractice()

  @Test func anAnswerWhoseReplyWasLostIsTheSameOneAgain() async throws {
    let run = run()
    #expect(api.starts == 0)
    api.isOffline = true
    await run.submit("4")
    guard case .answerFailed = run.phase else {
      Issue.record("It said it was saved")
      return
    }

    api.isOffline = false
    await run.retry()
    #expect(api.starts == 1)
    #expect(Set(api.sent.map(\.submissionID)).count == 1)
    #expect(run.asked.map(\.isRight) == [true, nil])
  }

  @Test func theLastAnswerEndsItAndAnEndThatFailedGoesAgain() async throws {
    let run = run(answered: [true, nil])
    #expect(run.index == 1)
    await run.submit("4")
    api.isOffline = true
    await run.next()
    guard case .finishFailed = run.phase else {
      Issue.record("It ended unsaved")
      return
    }

    api.isOffline = false
    await run.finish()
    guard case .finished(let marks) = run.phase else {
      Issue.record("It never ended")
      return
    }
    #expect(marks == StudyMarks(right: 2, wrong: 0, waiting: 0))
  }

  private func run(answered: [Bool?] = [nil, nil]) -> PracticeRun<String, Bool> {
    PracticeRun(
      asked: answered.enumerated().map { .init(id: "\($0.offset)", isRight: $0.element) },
      workID: nil, api: api, isRight: { $0 })
  }
}

@MainActor
private final class FakePractice: PracticeAPI {
  var isOffline = false
  var starts = 0
  var sent: [PracticeSubmission<String>] = []

  func start() async throws -> String {
    starts += 1
    return "work"
  }

  /// The school has it either way: only its reply is lost.
  func answer(_ given: PracticeSubmission<String>) async throws -> Bool? {
    sent.append(given)
    if isOffline { throw APIError.network }
    return true
  }

  func finish(_ workID: String) async throws -> StudyMarks? {
    if isOffline { throw APIError.network }
    return StudyMarks(right: 2, wrong: 0, waiting: 0)
  }
}
