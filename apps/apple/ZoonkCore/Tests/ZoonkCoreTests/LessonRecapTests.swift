import XCTest

@testable import ZoonkCore

final class LessonRecapTests: XCTestCase {
  func testAQuestionRecapsTheScreenItWasWrittenAfter() throws {
    var state = LessonPlayerState(
      lessonId: "lesson",
      steps: try [
        explanation("first", position: 0), check("quiz", position: 1),
        explanation("second", position: 2), check("last", position: 3),
      ])

    state.continueLesson()
    XCTAssertNil(state.recap, "\"Explain first\" brings the explanation after it instead")

    try answer(&state, right: false)
    state.continueLesson()
    state.continueLesson()
    XCTAssertEqual(state.recap?.step.id, "second")

    try answer(&state, right: true)
    state.continueLesson()
    XCTAssertEqual(state.currentStep?.id, "quiz")
    XCTAssertEqual(state.recap?.step.id, "first", "a missed question back at the end")
  }

  func testAQuestionWrittenBeforeItsExplanationsRecapsTheOneAfterItOnceChecked() throws {
    let steps = try [
      hook("hook", position: 0), check("quiz", position: 1),
      explanation("first", position: 2), explanation("second", position: 3),
    ]

    var state = LessonPlayerState(lessonId: "lesson", steps: steps)
    state.continueLesson()
    try answer(&state, right: false)
    state.continueLesson()
    state.continueLesson()
    state.continueLesson()
    XCTAssertEqual(state.currentStep?.id, "quiz")
    XCTAssertNil(state.recap, "the explanation after it may answer it")

    try answer(&state, right: true)
    XCTAssertEqual(state.recap?.step.id, "first")

    var explainedFirst = LessonPlayerState(lessonId: "lesson", steps: steps)
    explainedFirst.continueLesson()
    explainedFirst.explainFirst()
    explainedFirst.continueLesson()
    explainedFirst.continueLesson()
    XCTAssertEqual(explainedFirst.currentStep?.id, "quiz")
    XCTAssertNil(explainedFirst.recap)

    try answer(&explainedFirst, right: false)
    XCTAssertEqual(explainedFirst.recap?.step.id, "first")
  }

  func testALanguageTipsLinesStayAwayUntilTheQuestionThatAsksForThemIsChecked() throws {
    let tip = try step(
      "tip", position: 0, kind: "explanation",
      content: #"""
        {"title": "Ordering politely", "text": "Kafu, molim vas", "tip": {"language": "sr", "steps": [
          {"parts": [{"text": "Kafu, molim vas"}],
           "text": "Add molim vas to an order.", "translation": "A coffee, please"}]}}
        """#)

    var state = LessonPlayerState(lessonId: "lesson", steps: try [tip, check("quiz", position: 1)])
    state.continueLesson()
    XCTAssertEqual(state.currentStep?.id, "quiz")
    XCTAssertNil(state.recap)

    try answer(&state, right: false)
    XCTAssertEqual(state.recap?.step.id, "tip")
  }

  private func answer(_ state: inout LessonPlayerState, right: Bool) throws {
    let step = try XCTUnwrap(state.currentStep)
    let optionId = right ? "right" : "wrong"
    state.select(.check(optionId: optionId), for: step.id)
    let grade = try XCTUnwrap(LessonGrading.grade(.check(optionId: optionId), step: step))
    state.resolve(step.id, result: LessonStepResult(grade))
  }
}

private func step(_ id: String, position: Int, kind: String, content: String) throws -> LessonStep {
  try JSONDecoder().decode(
    LessonStep.self,
    from: Data(
      """
      {"id": "\(id)", "position": \(position), "skillId": null, "citation": null, "image": null,
       "imagePending": false, "kind": "\(kind)", "content": \(content)}
      """.utf8))
}

private func hook(_ id: String, position: Int) throws -> LessonStep {
  try step(
    id, position: position, kind: "hook", content: #"{"variant": "text", "text": "Guess why."}"#)
}

private func explanation(_ id: String, position: Int) throws -> LessonStep {
  try step(
    id, position: position, kind: "explanation",
    content: #"{"title": "\#(id)", "text": "It spreads out into a **cloud**. Then it settles."}"#)
}

private func check(_ id: String, position: Int) throws -> LessonStep {
  try step(
    id, position: position, kind: "check",
    content: #"""
      {"question": "Where is it?", "basis": null, "options": [
        {"id": "right", "isCorrect": true, "reason": "It is.", "text": "A cloud"},
        {"id": "wrong", "isCorrect": false, "reason": "It isn't.", "text": "A ball"}]}
      """#)
}
