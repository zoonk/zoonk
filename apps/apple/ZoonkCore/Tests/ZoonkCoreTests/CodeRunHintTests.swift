import Testing
import ZoonkCore

/// The same vectors as main's `runHint` tests, so every client names the same mistake.
struct CodeRunHintTests {
  private func hint(
    _ expected: String, _ output: String, input: [String] = [], readLines: Int? = nil,
    mistakes: [(output: String, feedback: String)] = []
  ) -> CodeRunHint? {
    CodeRunHint.of(
      expected: expected, output: output, input: input, readLines: readLines, mistakes: mistakes)
  }

  @Test func anInputTheProgramDidntReadComesBeforeTheOutput() {
    #expect(
      hint("Producto: Botella\nBotella", "Botella", input: ["Botella"], readLines: 0)
        == .inputNotRead)
    #expect(
      hint("a\nb", "a", input: ["x", "y"], readLines: 1) == .inputPartlyRead(read: 1, count: 2))
    #expect(
      hint(
        "Producto: Botella\nBotella", "Producto:Botella\nBotella", input: ["Botella"], readLines: 1)
        == .spacing(line: 1, actual: "Producto:Botella", expected: "Producto: Botella"))
  }

  @Test func theFirstDifferingLineSaysHowItDiffers() {
    #expect(
      hint("3\n5\n15\n8", "3\n5.0\n15\n8.0") == .decimal(line: 2, actual: "5.0", expected: "5"))
    #expect(hint("3\n5\n15\n8", "3\n5\n4\n8") == .differs(line: 3, actual: "4", expected: "15"))
    #expect(hint("Hola", "hola") == .letterCase(line: 1, actual: "hola", expected: "Hola"))
    #expect(hint("a\nb", "a") == .missing(line: 2, expected: "b"))
    #expect(hint("a", "a\nb") == .extra(line: 2, actual: "b"))
    #expect(hint("5", "5.00") == .decimal(line: 1, actual: "5.00", expected: "5"))
    #expect(hint("5.5", "5.50") == .numberFormat(line: 1, actual: "5.50", expected: "5.5"))
    #expect(hint("a\nb", "a\n\nb") == .blank(line: 2, expected: "b"))
    #expect(hint("a\n\nb", "a\nc\nb") == .shouldBeBlank(line: 2, actual: "c"))
    #expect(hint("x", "x") == nil)
  }

  @Test func numbersOfAnyLengthCompareByTheirDigits() {
    #expect(
      hint("9007199254740993", "9007199254740992")
        == .differs(line: 1, actual: "9007199254740992", expected: "9007199254740993"))
    #expect(
      hint("5", "5.0000000000000001")
        == .differs(line: 1, actual: "5.0000000000000001", expected: "5"))
    #expect(hint("7", "007") == .numberFormat(line: 1, actual: "007", expected: "7"))
    #expect(hint("0", "-0") == .numberFormat(line: 1, actual: "-0", expected: "0"))
    #expect(hint("0", "-0.0") == .decimal(line: 1, actual: "-0.0", expected: "0"))
    #expect(hint("-3", "3") == .differs(line: 1, actual: "3", expected: "-3"))
  }

  @Test func letterCaseLowersTheWholeLine() {
    #expect(hint("ος", "ΟΣ") == .letterCase(line: 1, actual: "ΟΣ", expected: "ος"))
  }

  @Test func aMissingOrExtraBlankLineIsNamedWithoutAValue() {
    #expect(hint("a\n\nb", "a") == .missingBlank(line: 2))
    #expect(hint("a", "a\n\nb") == .extraBlank(line: 2))
  }

  @Test func anAuthoredMistakeWins() {
    let mistakes = [(output: "3\n5\n4\n8", feedback: "Multiply the price by the count.")]
    #expect(
      hint("3\n5\n15\n8", "3\n5\n4\n8 ", mistakes: mistakes)
        == .authored("Multiply the price by the count."))
  }

  @Test func aLongValueIsCutAndKeepsItsCodeQuote() {
    let long = String(repeating: "a", count: 59) + "`bc"
    #expect(
      hint("x", long)
        == .differs(line: 1, actual: String(repeating: "a", count: 59) + "'…", expected: "x"))
  }

  @Test func aBacktickWithACombiningMarkIsReplacedToo() {
    #expect(hint("x", "a`\u{301}") == .differs(line: 1, actual: "a'\u{301}", expected: "x"))
  }
}
