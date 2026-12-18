import Foundation
import Testing
import ZoonkWire

@testable import ZoonkCore

/// Main's `lesson-order.ts` and `arrangeQueue`: what each order plays first, and what a switch
/// reports with the completion.
struct LessonOrderTests {
  private let steps = try! [
    explanation("context", position: 0),
    check("decide", position: 1),
    explanation("why", position: 2, explains: 1),
    explanation("more", position: 3, explains: 1),
    check("last", position: 4),
  ]

  @Test func eachOrderPlacesTheLinkedExplanationsAroundTheirDecision() {
    let tryFirst = LessonPlayerState(lessonId: "lesson", steps: steps)
    let explainFirst = LessonPlayerState(lessonId: "lesson", steps: steps, order: .explainFirst)

    #expect(tryFirst.queue == ["context", "decide", "why", "more", "last"])
    #expect(explainFirst.queue == ["context", "why", "more", "decide", "last"])
  }

  /// Main's `getExplanationsAfter`: a decision tried first offers no earlier screen beside it,
  /// since its own explanations come next.
  @Test func aDecisionTriedFirstOffersNoScreenBesideIt() {
    var state = LessonPlayerState(lessonId: "lesson", steps: steps)
    state.continueLesson()

    #expect(state.currentStep?.id == "decide")
    #expect(state.explanationsFollow)
    #expect(state.recap?.step.id == "context", "the explain panel keeps it")
  }

  @Test func aLessonWithoutLinksHasNoOrderToSwitch() throws {
    let state = LessonPlayerState(
      lessonId: "lesson", steps: try [explanation("a", position: 0), check("b", position: 1)],
      orderNoticeOwed: true)

    #expect(state.otherOrder == nil)
    #expect(state.orderNotice == nil)
    #expect(state.order.override == nil)
  }

  @Test func switchingEarlyReordersFromTheScreenInPlayAndIsReportedWhenKept() {
    var state = LessonPlayerState(lessonId: "lesson", steps: steps)
    state.continueLesson()
    #expect(state.currentStep?.id == "decide")
    #expect(state.otherOrder == .explainFirst)

    state.switchOrder()

    #expect(state.queue == ["context", "why", "more", "decide", "last"])
    #expect(state.currentStep?.id == "why")
    #expect(state.otherOrder == .tryFirst, "and back again")
    #expect(state.order.override == .some(.explainFirst))
  }

  @Test func switchingAfterAnAnswerIsNotReported() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: steps, order: .explainFirst)
    state.continueLesson()
    state.continueLesson()
    state.continueLesson()
    let decide = try #require(state.currentStep)
    state.select(.check(optionId: "right"), for: decide.id)
    let grade = try #require(
      LessonGrading.grade(.check(optionId: "right"), step: decide, locale: Locale(identifier: "en"))
    )
    state.resolve(decide.id, result: LessonStepResult(grade))

    #expect(state.otherOrder == nil, "the decision's explanations are behind it")
    #expect(state.order.override == .some(nil))
  }

  @Test func theNoticeShowsOnTheFirstScreenTheOrderMovesUntilSwitched() {
    var state = LessonPlayerState(
      lessonId: "lesson", steps: steps, order: .explainFirst, orderNoticeOwed: true)
    #expect(state.orderNotice == nil, "the context screen isn't moved")

    state.continueLesson()
    #expect(state.currentStep?.id == "why")
    #expect(state.orderNotice == .explainFirst)

    state.switchOrder()
    #expect(state.currentStep?.id == "decide")
    #expect(state.orderNotice == nil)
  }

  @Test func theRunConfirmsEachMoveAndCountsNothing() throws {
    let situation = try JSONDecoder().decode(
      Situation.self,
      from: Data(
        contentsOf: repoRootURL().appending(
          path: "packages/core/src/library/simulations/golden/parcelamento.json")))
    let run = simulation("run", position: 0, screen: .run, situation: situation)
    let twist = simulation(
      "twist", position: 1, screen: .twist(id: situation.twists[0].id), situation: situation)
    var state = LessonPlayerState(lessonId: "lesson", steps: [run, twist])

    #expect(!run.isAnswerable)
    #expect(twist.isAnswerable)

    state.select(
      .simulation(choices: [SituationChoice(beat: "jan", move: "buy")], optionId: nil), for: "run")
    state.continueLesson()
    #expect(state.revealed["run"] == 1)
    #expect(state.currentStep?.id == "run", "the consequence shows first")

    state.continueLesson()
    #expect(state.currentStep?.id == "twist")
    #expect(state.firstVerdicts.isEmpty)
  }
}

private func decode(_ json: String) throws -> LessonStep {
  try JSONDecoder().decode(LessonStep.self, from: Data(json.utf8))
}

private func explanation(_ id: String, position: Int, explains: Int? = nil) throws -> LessonStep {
  let link = explains.map { #", "explains": \#($0)"# } ?? ""
  return try decode(
    #"""
    {"id": "\#(id)", "position": \#(position), "kind": "explanation",
     "content": {"title": "\#(id)", "text": "Some words."\#(link)}}
    """#)
}

private func check(_ id: String, position: Int) throws -> LessonStep {
  try decode(
    #"""
    {"id": "\#(id)", "position": \#(position), "kind": "check",
     "content": {"question": "Which?", "basis": null, "options": [
       {"id": "right", "isCorrect": true, "reason": "It is.", "text": "This"},
       {"id": "wrong", "isCorrect": false, "reason": "It isn't.", "text": "That"}]}}
    """#)
}

private func simulation(
  _ id: String, position: Int, screen: SimulationContent.Screen, situation: Situation
) -> LessonStep {
  LessonStep(
    id: id, position: position,
    content: .simulation(SimulationContent(screen: screen, situation: situation)))
}
