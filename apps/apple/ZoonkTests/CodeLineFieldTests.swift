import SwiftUI
import Testing
import UIKit

@testable import Zoonk

@MainActor
struct CodeLineFieldTests {
  private let catalog = CodeLanguages(catalog: .bundled)
  private let program = "class Main {\n  /* Before:\n  return total;\n  */\n}"

  private func field(_ text: String, tokens: [CodeHighlight.Token]) -> CodeLineField {
    CodeLineField(
      text: .constant(text), isEditing: .constant(false), tokens: tokens, label: "Line 3",
      onSubmit: {})
  }

  private func color(of word: String, in view: UITextView) -> UIColor? {
    let range = (view.text as NSString).range(of: word)
    return view.textStorage.attribute(.foregroundColor, at: range.location, effectiveRange: nil)
      as? UIColor
  }

  private func show(_ field: CodeLineField, with coordinator: CodeLineField.Coordinator)
    -> UITextView
  {
    let view = CodeLineTextView()
    coordinator.parent = field
    coordinator.style = .init(font: .monospacedSystemFont(ofSize: 15, weight: .regular), rowGap: 0)
    coordinator.show(field.text, in: view)
    return view
  }

  /// The line sits inside a comment that opened above it, so `return` reads as a comment there.
  @Test func colorsTheLineAsTheWholeProgramReadsIt() {
    let lines = CodeHighlight.lines(of: program, scanner: catalog.scanner(named: "java"))
    let line = field("  return total;", tokens: lines[2])
    let view = show(line, with: line.makeCoordinator())

    #expect(color(of: "return", in: view) == UIColor(resource: .mutedForeground))
  }

  /// A newer catalog colors the same text differently, and the field shows its new colors.
  @Test func restylesWhenTheProgramsColorsChangeForTheSameText() {
    let text = "  return total;"
    let plain = field(text, tokens: [CodeHighlight.Token(kind: .plain, text: text)])
    let coordinator = plain.makeCoordinator()
    let view = show(plain, with: coordinator)
    #expect(color(of: "return", in: view) == UIColor(resource: .foreground))

    let keyword = field(
      text,
      tokens: [
        CodeHighlight.Token(kind: .plain, text: "  "),
        CodeHighlight.Token(kind: .keyword, text: "return"),
        CodeHighlight.Token(kind: .plain, text: " total;"),
      ])
    coordinator.parent = keyword
    coordinator.show(text, in: view)

    #expect(color(of: "return", in: view) == UIColor(resource: .vizAccentText))
  }
}
