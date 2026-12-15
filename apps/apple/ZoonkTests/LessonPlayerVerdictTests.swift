import Foundation
import XCTest

@testable import Zoonk

final class LessonPlayerVerdictTests: XCTestCase {
  func testSelfCorrectingMissShowsFixingVerdictUntilAnswerChanges() throws {
    let json = #"""
      {"id": "blank", "position": 0, "skillId": null, "kind": "fillBlank", "wordHints": null,
       "exercise": {"id": "blank", "position": 0, "kind": "fillBlank",
         "content": {"template": "Je [BLANK] ici.", "answers": ["suis"], "distractors": ["es"], "feedback": "Je → suis."},
         "sentence": null, "word": null, "wordBankOptions": [], "sentenceWordOptions": [],
         "readingPromptWords": [], "fillBlankOptions": [], "translationOptions": [],
         "vocabularyOptions": [], "matchColumnsRightItems": []}}
      """#
    let step = try JSONDecoder().decode(LessonStep.self, from: Data(json.utf8))
    var state = LessonPlayerState(lessonId: "lesson", steps: [step])
    let built = LessonAnswer.fillBlank(userAnswers: ["est"])
    state.select(built, for: step.id)
    state.resolve(
      step.id, result: LessonStepResult(try XCTUnwrap(LessonGrading.grade(built, step: step))))

    XCTAssertEqual(ShownVerdict(state)?.fixing, true, "the bar says Not quite")
    XCTAssertNil(ShownVerdict(state)?.result, "with no answer shown")

    state.select(.fillBlank(userAnswers: ["suis"]), for: step.id)
    XCTAssertNil(ShownVerdict(state), "Check is back")
  }

  func testDisputedSpokenTakeShowsNotCountedVerdict() throws {
    let json = #"""
      {"id": "say", "position": 0, "skillId": null, "citation": null, "image": null,
       "imagePending": false, "kind": "spokenAnswer",
       "content": {"language": "fr", "prompt": "Say hello.", "targetText": "Bonjour",
         "romanization": null, "translation": null}}
      """#
    let step = try JSONDecoder().decode(LessonStep.self, from: Data(json.utf8))
    var disputed = LessonStepResult(
      isCorrect: false, answerText: "Bonsoir", correctAnswer: "Bonjour", feedback: nil)
    disputed.countNeitherWay()

    XCTAssertEqual(LessonVerdict.of(disputed, step: step).name, "notCounted")
  }
}
