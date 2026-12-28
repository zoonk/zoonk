import CoreText
import SwiftUI
import Testing
import UIKit

@testable import Zoonk

struct BorrowedSignsTests {
  /// The fonts `text` draws in, with "missing" for an empty box.
  private func fonts(_ text: AttributedString, _ font: UIFont) -> [String] {
    let words = NSMutableAttributedString(text)
    words.addAttribute(.font, value: font, range: NSRange(location: 0, length: words.length))
    let runs = CTLineGetGlyphRuns(CTLineCreateWithAttributedString(words)) as? [CTRun] ?? []

    return runs.map { run in
      let attributes = CTRunGetAttributes(run) as? [NSAttributedString.Key: Any]
      var glyphs = [CGGlyph](repeating: 0, count: CTRunGetGlyphCount(run))
      CTRunGetGlyphs(run, CFRange(), &glyphs)
      return glyphs.contains(0) ? "missing" : (attributes?[.font] as? UIFont)?.fontName ?? ""
    }
  }

  @Test(
    "a sign Geist lacks is the system font's, at every text size, and no other letter is",
    arguments: DynamicTypeSize.allCases)
  func systemSigns(_ size: DynamicTypeSize) {
    for style in [TypeStyle.reading, .question, .lessonText, .answerOption, .meta] {
      let font = style.uiFont(size, legibility: nil)

      for sign in ["♭", "♮", "♯", "◦", "⅖"] {
        #expect(fonts(AttributedString(sign), font).first?.hasPrefix(".SF") == true)
      }

      #expect(fonts("θ", font).first?.hasPrefix(".SF") == false)
    }
  }

  @Test("a sign after a Japanese or Korean letter is the system font's too")
  func signsAfterOtherScripts() {
    let font = TypeStyle.reading.uiFont(.large, legibility: nil)

    for name in ["ミ♭", "파♯"] {
      #expect(fonts(AttributedString(name).signsApart(), font).last?.hasPrefix(".SF") == true)
    }
  }
}
