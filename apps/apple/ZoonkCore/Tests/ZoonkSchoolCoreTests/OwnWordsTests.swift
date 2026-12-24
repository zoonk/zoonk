import Foundation
import Testing
import ZoonkSchoolCore

struct OwnWordsTests {
  private func mark(_ id: String, _ span: Range<Int>) -> TextMark {
    TextMark(id: id, level: 3, span: span)
  }

  @Test func everyWordStaysWhenPassagesOverlapAndTheOpenOneShowsWhole() {
    let text = "abcdefghijklmno"
    let marks = [mark("a", 2..<8), mark("b", 5..<12)]
    let closed = TextPiece.cut(text, marks: marks, openID: nil)
    #expect(closed.map(\.text) == ["ab", "cdefgh", "ijkl", "mno"])
    #expect(closed.map(\.mark?.id) == [nil, "a", "b", nil])

    let open = TextPiece.cut(text, marks: marks, openID: "b")
    #expect(open.map(\.text) == ["ab", "cde", "fghijkl", "mno"])
  }

  /// The school's side counts an emoji as two, and a passage after one would start a letter late.
  @Test func aPassageAfterAnEmojiStartsAtItsOwnFirstLetter() {
    let pieces = TextPiece.cut("A 🐟 swam home", marks: [mark("a", 5..<9)], openID: nil)
    #expect(pieces.map(\.text) == ["A 🐟 ", "swam", " home"])
  }

  @Test func movingTheirOwnWordsAroundIsNeverAPasteAndSomebodyElsesIs() {
    let own =
      "The river rose for three days before anyone in the valley noticed that the old bridge had begun to lean toward the mill. "
    var watch = PasteWatch()
    watch.note(own)
    watch.note("")
    watch.paste(own, into: "")
    #expect(!watch.hasPasted)

    watch.paste(
      String(repeating: "Someone else wrote this about the same river. ", count: 4), into: own)
    #expect(watch.hasPasted)
    let left = watch.pastes
    watch.paste(String(repeating: "And this came while it was being saved. ", count: 4), into: own)
    watch.tell(of: left)
    #expect(watch.hasPasted)
    watch.tell(of: watch.pastes)
    #expect(!watch.hasPasted)
  }

  /// The school's side answers with a word's number: counted another way, the wrong word lights up as
  /// a child reads.
  @Test func wordsAreCountedAcrossParagraphsAndMarksAloneAreNone() {
    let words = ReadWord.paragraphs(of: "“Olá!” — disse Ana.\nEla riu.\n\nO rio 3 subiu.")
    #expect(words.map(\.count) == [5, 4])
    #expect(words.flatMap(\.self).map(\.index) == Array(0...8))
    #expect(words[0][0].text == "“Olá!” — ")
    #expect(words[0].map(\.text).joined() == "“Olá!” — disse Ana.\nEla riu.")
  }

  /// The web's own cases, in `signed-words.test.ts` and `written-fractions.test.ts`.
  @Test func aFractionIsSignedAsDigitsAndABedroomStaysABedroom() {
    let said = SignedWords.join(
      ["Ana comeu **metade**.", #"Quanto é $\frac{1}{4} \times 2$?"#, #"$\frac{1}{2}$"#, "2", nil],
      plain: { $0.replacingOccurrences(of: "**", with: "") })
    #expect(said == "Ana comeu metade.\nQuanto é 1/4 x 2?\n1/2\n2")
    #expect(SignedWords.formula(#"25\%"#) == "25%")
    #expect(SignedWords.formula(#"5\,\text{cm}"#) == "5 cm")
    #expect(
      SignedWords.fractions(in: "Comi dois terços da pizza no quarto.")
        == "Comi 2/3 da pizza no quarto.")
    #expect(SignedWords.fractions(in: "um quartos") == "um quartos")
  }
}
