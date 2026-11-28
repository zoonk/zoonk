import SwiftUI
import UIKit

/// Main's `ActivityCodeLineInput`: one line of a program the learner edits, in the program's colors
/// as they type. It wraps as a read-only line does: it breaks at any character, so a deep indent
/// never leaves its first row empty, and its other rows hang at its indent (`CodeIndent`). SwiftUI's
/// field can do neither, so this is UIKit's. Return runs `onSubmit`, and a paste keeps to the line.
/// Disabled, it stays a field that can't change, so nothing around it moves.
struct CodeLineField: UIViewRepresentable {
  @Binding var text: String
  @Binding var isEditing: Bool
  let language: String?
  let label: String
  let onSubmit: () -> Void

  func makeCoordinator() -> Coordinator {
    Coordinator(self)
  }

  func makeUIView(context: Context) -> UITextView {
    let field = UITextView(usingTextLayoutManager: true)
    field.delegate = context.coordinator
    field.backgroundColor = .clear
    field.isScrollEnabled = false
    field.textContainerInset = .zero
    field.textContainer.lineFragmentPadding = 0
    field.textContainer.lineBreakMode = .byCharWrapping
    field.autocapitalizationType = .none
    field.autocorrectionType = .no
    field.spellCheckingType = .no
    field.smartQuotesType = .no
    field.smartDashesType = .no
    field.smartInsertDeleteType = .no
    field.inlinePredictionType = .no
    field.keyboardType = .asciiCapable
    field.returnKeyType = .go
    field.adjustsFontForContentSizeCategory = false
    field.setContentHuggingPriority(.defaultLow, for: .horizontal)
    field.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
    return field
  }

  func updateUIView(_ field: UITextView, context: Context) {
    let coordinator = context.coordinator
    coordinator.parent = self
    coordinator.style = Style(
      font: TypeStyle.code.uiFont(
        dynamicTypeSize: context.environment.dynamicTypeSize,
        legibility: context.environment.legibilityWeight),
      rowGap: TypeStyle.code.rowGap(context.environment.dynamicTypeSize))
    field.isEditable = context.environment.isEnabled
    field.tintColor = UIColor(resource: .foreground)
    field.accessibilityLabel = label

    coordinator.show(text, in: field)

    // Only when the screen ends the editing, such as Run taking the keyboard away, and after this
    // update: resigning during it loops SwiftUI's graph.
    if coordinator.isEditing, !isEditing {
      coordinator.isEditing = false
      Task { @MainActor in
        field.resignFirstResponder()
      }
    }
  }

  func sizeThatFits(_ proposal: ProposedViewSize, uiView field: UITextView, context: Context)
    -> CGSize?
  {
    let width = proposal.width ?? .greatestFiniteMagnitude
    context.coordinator.wrap(field, at: width)
    let size = field.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude))
    return CGSize(width: proposal.width ?? size.width, height: size.height)
  }

  struct Style: Equatable {
    let font: UIFont
    let rowGap: CGFloat
  }

  @MainActor
  final class Coordinator: NSObject, UITextViewDelegate {
    var parent: CodeLineField
    var style: Style?
    var isEditing = false
    private var width = CGFloat.greatestFiniteMagnitude
    private var shown: (text: String, style: Style?, width: CGFloat)?

    init(_ parent: CodeLineField) {
      self.parent = parent
    }

    func wrap(_ field: UITextView, at width: CGFloat) {
      self.width = width
      show(field.text, in: field)
    }

    /// Restyles in place, so the caret stays where the learner left it.
    func show(_ text: String, in field: UITextView) {
      guard let style, shown?.text != text || shown?.style != style || shown?.width != width
      else {
        return
      }

      shown = (text, style, width)

      if field.text != text {
        field.text = text
      }

      let colored = colors(of: text, style: style)
      let storage = field.textStorage
      storage.beginEditing()
      storage.setAttributes(colored.base, range: NSRange(location: 0, length: storage.length))

      for (range, color, isComment) in colored.runs {
        storage.addAttribute(.foregroundColor, value: color, range: range)

        if isComment {
          storage.addAttribute(.font, value: style.font.italic, range: range)
        }
      }

      storage.endEditing()
      field.typingAttributes = colored.base
    }

    private func colors(of text: String, style: Style) -> (
      base: [NSAttributedString.Key: Any], runs: [(NSRange, UIColor, Bool)]
    ) {
      let column = ("0" as NSString).size(withAttributes: [.font: style.font]).width
      let paragraph = NSMutableParagraphStyle()
      paragraph.lineBreakMode = .byCharWrapping
      paragraph.lineSpacing = style.rowGap
      paragraph.defaultTabInterval = CGFloat(CodeLineText.tabSize) * column
      paragraph.tabStops = []
      paragraph.headIndent = CodeIndent.hang(
        CGFloat(CodeLineText(text).indent) * column,
        across: width == .greatestFiniteMagnitude ? nil : width)

      var runs: [(NSRange, UIColor, Bool)] = []
      var location = 0

      for token in CodeHighlight.lines(of: text, language: parent.language).first ?? [] {
        let length = (token.text as NSString).length
        if let color = token.kind.uiColor {
          runs.append((NSRange(location: location, length: length), color, token.kind == .comment))
        }
        location += length
      }

      return (
        [
          .font: style.font, .paragraphStyle: paragraph,
          .foregroundColor: UIColor(resource: .foreground),
        ], runs
      )
    }

    func textView(
      _ field: UITextView, shouldChangeTextIn range: NSRange, replacementText typed: String
    ) -> Bool {
      guard typed.contains(where: \.isNewline) else {
        return true
      }

      if typed.count == 1 {
        parent.onSubmit()
      } else {
        field.insertText(typed.filter { !$0.isNewline })
      }

      return false
    }

    func textViewDidChange(_ field: UITextView) {
      parent.text = field.text
      show(field.text, in: field)
    }

    func textViewDidBeginEditing(_ field: UITextView) {
      isEditing = true
      parent.isEditing = true
    }

    func textViewDidEndEditing(_ field: UITextView) {
      isEditing = false
      parent.isEditing = false
    }
  }
}

extension CodeLineText {
  /// A line's indentation in columns, as drawn.
  init(_ text: String) {
    self.init([CodeHighlight.Token(kind: .plain, text: text)])
  }
}

extension CodeHighlight.Kind {
  /// `CodeHighlight.styled`'s colors, for UIKit text; nil keeps the text's own.
  fileprivate var uiColor: UIColor? {
    switch self {
    case .keyword: UIColor(resource: .vizAccentText)
    case .builtin: UIColor(resource: .vizSecondaryText)
    case .number, .string: UIColor(resource: .vizHighlightText)
    case .comment: UIColor(resource: .mutedForeground)
    case .plain: nil
    }
  }
}

extension UIFont {
  fileprivate var italic: UIFont {
    fontDescriptor.withSymbolicTraits(.traitItalic).map { UIFont(descriptor: $0, size: pointSize) }
      ?? self
  }
}
