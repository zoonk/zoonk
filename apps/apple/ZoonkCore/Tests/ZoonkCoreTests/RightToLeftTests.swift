import XCTest

@testable import ZoonkCore

final class RightToLeftTests: XCTestCase {
  private struct Case: Decodable {
    struct Piece: Decodable {
      let apart: Bool
      let text: String
    }

    let name: String
    let pieces: [Piece]
    let drawn: [String]
  }

  func testKeepsAPhrasesMarksOnItsOwnSideAsMainDoes() throws {
    let file = repoRootURL().appending(
      path: "packages/utils/src/right-to-left-native-fixtures.json")
    let cases = try JSONDecoder().decode([Case].self, from: Data(contentsOf: file))

    XCTAssertFalse(cases.isEmpty)

    for fixture in cases {
      let text = fixture.pieces.reduce(into: AttributedString()) { text, piece in
        var words = AttributedString(piece.text)
        if piece.apart { words.inlinePresentationIntent = .stronglyEmphasized }
        text += words
      }
      let drawn = String(text.isolatingRightToLeft.characters)
        .replacing("\u{2067}", with: "⟦").replacing("\u{2069}", with: "⟧")

      XCTAssertEqual(drawn, fixture.drawn.joined(), fixture.name)
    }
  }

  func testReadsALanguagesDirectionFromItsScript() {
    for language in ["he", "arz", "fa", "ur", "pbt"] {
      XCTAssertTrue(Locale.Language(identifier: language).isRightToLeft, language)
    }
    for language in ["en", "sr", "ja"] {
      XCTAssertFalse(Locale.Language(identifier: language).isRightToLeft, language)
    }
  }
}
