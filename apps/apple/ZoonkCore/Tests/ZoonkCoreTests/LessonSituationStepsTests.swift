import Foundation
import Testing
import ZoonkWire

@testable import ZoonkCore

/// Main's situation steps: a move inside a situation shows what it causes and never counts, the
/// learner's own rule is never graded, a way back marks the last move, and a world's replay opens on
/// the decision.
struct LessonSituationStepsTests {
  @Test func aSituationsActivityMoveHasNoVerdictAndNeverComesBack() throws {
    let decide = try poster("decide", position: 0)
    var state = LessonPlayerState(lessonId: "lesson", steps: [decide])

    #expect(!decide.isAnswerable)
    #expect(!decide.isRetried)

    let answer = LessonAnswer.activity(.choice(optionId: "same"))
    state.select(answer, for: "decide")
    let grade = try #require(
      LessonGrading.grade(answer, step: decide, locale: Locale(identifier: "en")))
    #expect(grade.correctAnswer == nil, "no right answer shows")
    #expect(grade.feedback == "Print Swap stays at 16.")

    state.resolve("decide", result: LessonStepResult(grade), counts: false)
    #expect(state.countedVerdict("decide") == nil, "no right or wrong sound")
    #expect(state.firstVerdicts.isEmpty)
    #expect(state.queue == ["decide"])
  }

  @Test func aWayBackMarksTheMoveMadeAtItsDecisionByItsWords() throws {
    let decide = try poster("decide", position: 0)
    let wayBack = try poster("back", position: 1, replays: 0, ids: ["x", "y", "z"])
    var state = LessonPlayerState(lessonId: "lesson", steps: [decide, wayBack])

    #expect(state.lastMoveId(wayBack) == nil)
    state.select(.activity(.choice(optionId: "mid")), for: "decide")
    #expect(state.lastMoveId(wayBack) == "z")
    #expect(state.lastMoveId(decide) == nil)
  }

  @Test func theLearnersRuleMovesOnWithoutACheckAndAPrefilledOneIsASentence() throws {
    let built = try rule("built", position: 0, initial: [nil, "every"])
    let prefilled = try rule("prefilled", position: 1, initial: ["money", "every"])
    var state = LessonPlayerState(lessonId: "lesson", steps: [built, prefilled])

    #expect(built.isSituationRule)
    #expect(built.prefilledRule == nil)
    #expect(prefilled.prefilledRule == .activity(.selection(["money", "every"])))
    #expect(!built.isAnswerable)

    state.continueLesson()
    #expect(state.currentStep?.id == "prefilled", "Not now moves on without a sentence")
    #expect(state.results.isEmpty)
  }

  @Test func optionsThatAreOneSlidersValuesDriveIt() throws {
    let fields = try JSONDecoder().decode(FormulaModelFields.self, from: Data(posterFields.utf8))
    let decide = try poster("decide", position: 0)
    guard case .activity(let content) = decide.content else { throw Unexpected() }

    #expect(fields.decidedSlider(check: content.check, situated: true) == "size")
    #expect(fields.decidedSlider(check: content.check, situated: false) == nil)
  }

  @Test func aWorldsReplayOpensOnTheRunScreen() throws {
    let situation = try JSONDecoder().decode(
      Situation.self,
      from: Data(
        contentsOf: repoRootURL().appending(
          path: "packages/core/src/library/simulations/golden/parcelamento.json")))
    let steps = [
      try poster("context", position: 0),
      LessonStep(
        id: "run", position: 1,
        content: .simulation(SimulationContent(screen: .run, situation: situation))),
      LessonStep(
        id: "back", position: 2,
        content: .simulation(SimulationContent(screen: .wayBack, situation: situation))),
    ]

    #expect(LessonPlace.replay("back", in: steps)?.stepId == "run")
    #expect(LessonPlace.replay("context", in: steps) == nil, "only a kept decision replays")
    #expect(LessonPlace.replay(nil, in: steps) == nil)
  }

  /// Core's `spectralColor`, on the values main draws.
  @Test func aWavelengthDrawsTheColorMainDraws() {
    let expected: [Double: SpectralColor.RGB] = [
      380: .init(red: 97, green: 0, blue: 97), 434: .init(red: 40, green: 0, blue: 255),
      486: .init(red: 0, green: 239, blue: 255), 527: .init(red: 82, green: 255, blue: 0),
      589: .init(red: 255, green: 226, blue: 0), 656: .init(red: 255, green: 0, blue: 0),
      780: .init(red: 97, green: 0, blue: 0),
    ]

    for (nm, color) in expected {
      #expect(SpectralColor.color(nm: nm) == color, "\(nm) nm")
    }
  }
}

private struct Unexpected: Error {}

private let posterFields = #"""
  {"outputs": [{"formula": "size", "id": "size", "label": "Print Swap size"}],
   "variables": [{"initial": 16, "label": "Size", "max": 36, "min": 12, "name": "size", "step": 4}]}
  """#

private func poster(
  _ id: String, position: Int, replays: Int? = nil, ids: [String] = ["big", "same", "mid"]
) throws -> LessonStep {
  let link = replays.map { #"{"replays": \#($0)}"# } ?? "{}"
  return try JSONDecoder().decode(
    LessonStep.self,
    from: Data(
      #"""
      {"id": "\#(id)", "position": \#(position), "kind": "activity",
       "content": {"template": "formulaModel", "prompt": "Make the event name stand out.",
        "situation": \#(link), "fields": \#(posterFields),
        "check": {"kind": "choice", "question": "Which size?", "output": "size", "options": [
          {"id": "\#(ids[0])", "isCorrect": true, "reason": "Print Swap is now 32.",
           "text": "Set it to 32", "value": 32},
          {"id": "\#(ids[1])", "isCorrect": false, "reason": "Print Swap stays at 16.",
           "text": "Leave it at 16", "value": 16},
          {"id": "\#(ids[2])", "isCorrect": false, "reason": "Print Swap is now 24.",
           "text": "Set it to 24", "value": 24}]}}}
      """#.utf8))
}

private func rule(_ id: String, position: Int, initial: [String?]) throws -> LessonStep {
  let start = initial.map { $0.map { #", "initial": "\#($0)""# } ?? "" }
  return try JSONDecoder().decode(
    LessonStep.self,
    from: Data(
      #"""
      {"id": "\#(id)", "position": \#(position), "kind": "activity",
       "content": {"template": "slots", "prompt": "Build your rule.", "situation": {},
        "check": {"kind": "interaction", "explanation": "Check every month."},
        "fields": {"lead": "Before buying, check", "slots": [
          {"label": "With what", "cards": [
            {"accepted": true, "id": "money", "text": "the money left", "why": "It counts savings."},
            {"accepted": false, "id": "price", "text": "the price", "why": "It ignores bills."}]\#(start[0])},
          {"label": "When", "cards": [
            {"accepted": true, "id": "every", "text": "every month", "why": "July is checked."},
            {"accepted": false, "id": "first", "text": "the first month", "why": "July is not."}]\#(start[1])}]}}}
      """#.utf8))
}

/// Core's `splitSlotsLead`: each pick fills its own blank, or follows the lead when the blanks don't
/// match the slots.
struct SlotsLeadTests {
  private func fields(lead: String, slots: Int) throws -> SlotsFields {
    let slot = #"{"cards":[],"label":"Part"}"#
    let json =
      #"{"lead":"\#(lead)","slots":[\#(Array(repeating: slot, count: slots).joined(separator: ","))]}"#
    return try JSONDecoder().decode(SlotsFields.self, from: Data(json.utf8))
  }

  @Test func eachBlankTakesItsSlot() throws {
    let parts = try fields(lead: "When ___, I ____ it.", slots: 2).leadParts
    #expect(parts == ["When ", ", I ", " it."])
  }

  @Test func otherBlankCountsLeaveThePicksAfterTheLead() throws {
    #expect(try fields(lead: "When gas is high", slots: 2).leadParts == nil)
    #expect(try fields(lead: "When ___ is high", slots: 2).leadParts == nil)
  }
}
