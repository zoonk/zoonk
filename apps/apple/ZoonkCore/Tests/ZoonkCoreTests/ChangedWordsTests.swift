import XCTest

@testable import ZoonkCore

final class ChangedWordsTests: XCTestCase {
  private func segments(_ words: ChangedWords) -> [[String]] {
    words.segments.map { [$0.text, $0.changed ? "changed" : "plain"] }
  }

  func testMarksOnlyTheWordsThatDiffer() {
    let cases: [(answer: String, correct: String, marked: [[[String]]])] = [
      (
        "I live here", "I've lived here",
        [
          [["I live", "changed"], [" here", "plain"]],
          [["I've lived", "changed"], [" here", "plain"]],
        ]
      ),
      (
        "Ich anrufe dich morgen", "Ich rufe dich morgen an",
        [
          [["Ich ", "plain"], ["anrufe", "changed"], [" dich morgen", "plain"]],
          [
            ["Ich ", "plain"], ["rufe", "changed"], [" dich morgen ", "plain"], ["an", "changed"],
          ],
        ]
      ),
      (
        "Could you to help me?", "Could you help me?",
        [
          [["Could you ", "plain"], ["to", "changed"], [" help me?", "plain"]],
          [["Could you help me?", "plain"]],
        ]
      ),
      (
        "我吃饭了", "我吃了饭",
        [
          [["我吃饭", "plain"], ["了", "changed"]],
          [["我吃", "plain"], ["了", "changed"], ["饭", "plain"]],
        ]
      ),
    ]

    for (answer, correct, marked) in cases {
      let changed = ChangedWords.of(answer: answer, correct: correct)

      XCTAssertEqual([segments(changed.answer), segments(changed.correct)], marked, answer)
    }
  }
}
