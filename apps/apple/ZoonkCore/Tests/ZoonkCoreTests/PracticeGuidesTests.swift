import XCTest

@testable import ZoonkCore

/// Core's `practice-guides.json`: every tool's practice as the API sends it, and where a miss and
/// then the right presses leave each turn.
final class PracticeGuidesTests: XCTestCase {
  private struct Practice: Decodable {
    struct Play: Decodable {
      struct Press: Decodable {
        let press: String
        let isDone, missed: Bool
        let line: String?
        let placed, struck: [String]
      }

      let presses: [Press]
      let turn: String
    }

    let plays: [Play]
    let step: LessonStep
  }

  private static let data = Result {
    try Data(
      contentsOf: URL(filePath: #filePath)
        .appending(path: "../../../../../../packages/core/fixtures/practice-guides.json")
        .standardizedFileURL)
  }

  private func practices() throws -> [String: Practice] {
    try JSONDecoder().decode([String: Practice].self, from: Self.data.get())
  }

  func testEveryPracticeIsJudgedAsCoreJudgesIt() throws {
    let practices = try practices()
    XCTAssertGreaterThan(practices.count, 40)

    for (name, practice) in practices {
      let guide = try XCTUnwrap(practice.step.guide, name)

      for play in practice.plays {
        let turn = try XCTUnwrap(guide.turns.first { $0.id == play.turn }, name)
        var work = TurnWork()

        for expected in play.presses {
          // A right press is also what "Show me" would do from here.
          if !expected.missed {
            XCTAssertEqual(turn.finishing(work).first, expected.press, "\(name) \(turn.id)")
          }
          work.presses = turn.adding(expected.press, to: work)
          let progress = turn.progress(work)
          let place = "\(name) \(turn.id) after \(work.presses)"
          XCTAssertEqual(progress.isDone, expected.isDone, place)
          XCTAssertEqual(progress.missed, expected.missed, place)
          XCTAssertEqual(progress.line, expected.line, place)
          XCTAssertEqual(progress.placed, expected.placed, place)
          XCTAssertEqual(progress.struck, expected.struck, place)
        }
      }
    }
  }

  func testAPracticeLeftHalfWayOpensOnItsTurnAndIsNeverAskedAgain() throws {
    let step = try XCTUnwrap(practices()["plants"]?.step)
    let guide = try XCTUnwrap(step.guide)
    var work = GuideWork()

    // Every question missed once, then put right.
    for turn in guide.turns where turn.isGraded {
      guard case .pick(let pick) = turn.move,
        let miss = pick.options.first(where: { !$0.isCorrect })
      else { return XCTFail("\(turn.id) isn't a question") }
      work.presses[turn.id] = [miss.id] + turn.finishing(TurnWork(presses: [miss.id]))
    }
    work.at = 3
    let kept = String(decoding: try JSONEncoder().encode(work), as: UTF8.self)

    var state = LessonPlayerState(lessonId: "lesson", steps: [step])
    state.editPractice(work: [GuideWork.draftKey: kept])
    let place = try JSONDecoder().decode(
      LessonPlace.self, from: JSONEncoder().encode(try XCTUnwrap(state.place())))
    var returned = LessonPlayerState(lessonId: "lesson", steps: [step])
    returned.resume(from: [], place: place)
    XCTAssertEqual(returned.turn, 3)
    XCTAssertEqual(returned.segments, [.done, .done, .done, .current, .ahead, .ahead])

    let answer = LessonAnswer.activity(try .turns(work.played(guide)))
    let grade = try XCTUnwrap(LessonGrading.grade(answer, step: step, locale: .current))
    XCTAssertFalse(grade.isCorrect)
    returned.select(answer, for: step.id)
    returned.resolve(step.id, result: LessonStepResult(grade))
    XCTAssertEqual(returned.queue, [step.id])
    XCTAssertTrue(returned.playsTurns)

    var reopened = LessonPlayerState(lessonId: "lesson", steps: [step])
    reopened.resume(
      from: [
        LessonRunAnswer(
          stepId: step.id, answeredAt: .now, answer: answer, result: LessonStepResult(grade))
      ])
    XCTAssertEqual(reopened.queue, [step.id])
    XCTAssertEqual(reopened.phase, .completed)
  }
}
