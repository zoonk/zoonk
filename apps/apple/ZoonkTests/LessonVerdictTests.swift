import XCTest

@testable import Zoonk

/// An answer the server didn't check (the screen was fixed after the learner started) counts
/// neither way, so it never reads as wrong.
final class LessonVerdictTests: XCTestCase {
  func testAnAnswerTheServerDidntCheckIsNeverWrong() throws {
    let spoken = try step(
      #""kind": "spokenAnswer", "content": {"language": "fr", "prompt": "Say hello.", "targetText": "Bonjour", "romanization": null, "translation": null}"#
    )
    let check = try step(
      #""kind": "check", "content": {"question": "Capital of France?", "basis": null, "options": [{"id": "right", "isCorrect": true, "reason": "It is.", "text": "Paris"}, {"id": "wrong", "isCorrect": false, "reason": "That's Lyon.", "text": "Lyon"}]}"#
    )
    var result = LessonStepResult(
      isCorrect: false, answerText: "Bonsoir", correctAnswer: nil, feedback: nil)
    result.checked = false

    for step in [spoken, check] {
      let verdict = LessonVerdict.of(result, step: step)

      XCTAssertEqual(String(localized: verdict.title), "Not checked this time")
      XCTAssertEqual(verdict.tone, .neutral)
    }

    // A choice restored on a reopened lesson carries no text: still not checked, never a good
    // answer over nothing. Only "I don't know yet" reads that, with its sample.
    var restored = LessonStepResult(
      isCorrect: false, answerText: nil, correctAnswer: nil, feedback: nil)
    restored.checked = false

    XCTAssertEqual(
      String(localized: LessonVerdict.of(restored, step: check).title), "Not checked this time")
    XCTAssertEqual(
      String(localized: LessonVerdict.of(.sampleAnswer("Paris"), step: check).title),
      "Here's a good answer")
  }

  func testMatchColumnsVerdictShowsFirstTryCountAfterOneCorrection() throws {
    let pairs = ["uno", "dos", "tres", "cuatro", "cinco"].enumerated().map {
      LessonAnswer.Pair(left: $0.element, right: String($0.offset + 1))
    }
    let json = String(decoding: try JSONEncoder().encode(["pairs": pairs]), as: UTF8.self)
    let step = try JSONDecoder().decode(
      LessonStep.self,
      from: Data(
        """
        {"id": "match", "position": 0, "skillId": null, "kind": "matchColumns", "wordHints": null,
         "exercise": {"id": "match", "position": 0, "kind": "matchColumns", "content": \(json),
           "sentence": null, "word": null, "wordBankOptions": [], "sentenceWordOptions": [],
           "readingPromptWords": [], "fillBlankOptions": [], "translationOptions": [],
           "vocabularyOptions": [], "matchColumnsRightItems": []}}
        """.utf8))
    let corrected = try XCTUnwrap(
      LessonGrading.grade(.matchColumns(userPairs: pairs.reversed(), mistakes: 1), step: step))
    let shown = ShownVerdict(
      step: step, answer: .matchColumns(userPairs: pairs, mistakes: 1),
      result: LessonStepResult(corrected))
    XCTAssertEqual(shown.count?.right, 4)
  }

  private func step(_ kindAndContent: String) throws -> LessonStep {
    try JSONDecoder().decode(
      LessonStep.self,
      from: Data(
        """
        {"id": "s1", "position": 0, "skillId": null, "citation": null, "image": null,
         "imagePending": false, \(kindAndContent)}
        """.utf8))
  }
}
