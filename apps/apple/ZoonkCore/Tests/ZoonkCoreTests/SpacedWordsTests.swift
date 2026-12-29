import Testing

@testable import ZoonkCore

struct SpacedWordsTests {
  @Test("Breaks a spaced Japanese or Chinese line between its words, and other text as before")
  func keepsWordsWhole() {
    let joiner = LineBreaks.wordJoiner

    #expect("わたしは アンナです".keepingWordsWhole.replacing(joiner, with: "|") == "わ|た|し|は ア|ン|ナ|で|す")

    #expect(
      "こんにちは (konnichiwa)".keepingWordsWhole.replacing(joiner, with: "|")
        == "こ|ん|に|ち|は (konnichiwa)")

    for text in ["わたしはアンナです", "Kako ste?", "커피 한 잔"] {
      #expect(text.keepingWordsWhole == text)
    }
  }
}
