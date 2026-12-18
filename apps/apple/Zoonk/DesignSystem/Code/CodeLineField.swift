import SwiftUI
import UIKit

/// Main's `ActivityCodeLineInput`: one line of a program the learner edits, in the program's colors
/// as they type. `tokens` are the line's colors as the whole program reads them, so a comment or
/// string that opened on an earlier line colors it too. It wraps as a read-only line does: between
/// words, every row starting at its indentation drawn at the code's step (`CodeIndent`), its
/// leading spaces narrowed to that step and never wrapped apart from its code (`CodeLineTextView`).
/// SwiftUI's field can do neither, so this is UIKit's. Return runs `onSubmit`, and a paste keeps to
/// the line. Disabled, it stays a field that can't change, so nothing around it moves.
struct CodeLineField: UIViewRepresentable {
  @Binding var text: String
  @Binding var isEditing: Bool
  let tokens: [CodeHighlight.Token]
  let label: String
  var deepest = 0
  let onSubmit: () -> Void

  static func verticalInset(_ size: DynamicTypeSize, legibility: LegibilityWeight?) -> CGFloat {
    let font = TypeStyle.code.uiFont(dynamicTypeSize: size, legibility: legibility)
    return max(0, (44 - font.lineHeight) / 2)
  }

  func makeCoordinator() -> Coordinator {
    Coordinator(self)
  }

  func makeUIView(context: Context) -> CodeLineTextView {
    let field = CodeLineTextView()
    field.delegate = context.coordinator
    field.autocapitalizationType = .none
    field.autocorrectionType = .no
    field.spellCheckingType = .no
    field.smartQuotesType = .no
    field.smartDashesType = .no
    field.smartInsertDeleteType = .no
    field.inlinePredictionType = .no
    field.keyboardType = .asciiCapable
    field.returnKeyType = .go
    field.onSubmit = { [weak coordinator = context.coordinator] in coordinator?.parent.onSubmit() }
    field.setContentHuggingPriority(.defaultLow, for: .horizontal)
    field.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
    field.widthChanged = { [weak coordinator = context.coordinator, weak field] in
      if let coordinator, let field {
        coordinator.show(field.text, in: field)
      }
    }
    return field
  }

  func updateUIView(_ field: CodeLineTextView, context: Context) {
    let coordinator = context.coordinator
    coordinator.parent = self
    let style = Style(
      font: TypeStyle.code.uiFont(
        dynamicTypeSize: context.environment.dynamicTypeSize,
        legibility: context.environment.legibilityWeight),
      rowGap: TypeStyle.code.rowGap(context.environment.dynamicTypeSize),
      verticalInset: Self.verticalInset(
        context.environment.dynamicTypeSize, legibility: context.environment.legibilityWeight))
    coordinator.style = style
    if field.textContainerInset != style.textInset {
      field.textContainerInset = style.textInset
    }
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

  /// SwiftUI asks at several widths before it settles, so each is measured on a copy: styling the
  /// field for a width it won't get would leave its rows laid out for that one.
  func sizeThatFits(_ proposal: ProposedViewSize, uiView field: CodeLineTextView, context: Context)
    -> CGSize?
  {
    let width = proposal.width ?? .greatestFiniteMagnitude
    let size = context.coordinator.size(of: text, at: width)
    return CGSize(width: proposal.width ?? size.width, height: size.height)
  }

  struct Style: Equatable {
    let font: UIFont
    let rowGap: CGFloat
    let verticalInset: CGFloat

    var textInset: UIEdgeInsets {
      UIEdgeInsets(top: verticalInset, left: 0, bottom: verticalInset, right: 0)
    }
  }

  @MainActor
  final class Coordinator: NSObject, UITextViewDelegate {
    var parent: CodeLineField
    var style: Style?
    var isEditing = false
    private var shown: (text: String, colors: [Run], style: Style?, width: CGFloat)?
    private lazy var measure = CodeLineTextView()

    init(_ parent: CodeLineField) {
      self.parent = parent
    }

    func size(of text: String, at width: CGFloat) -> CGSize {
      guard let style else {
        return .zero
      }

      measure.textContainerInset = style.textInset
      measure.attributedText = attributed(text, style: style, width: width)
      return measure.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude))
    }

    /// Restyles in place for the field's own width, so the caret stays where the learner left it.
    func show(_ text: String, in field: UITextView) {
      let width = field.bounds.width > 0 ? field.bounds.width : .greatestFiniteMagnitude

      let colors = runs(of: text)

      guard let style,
        shown?.text.isSameProgram(as: text) != true || shown?.colors != colors
          || shown?.style != style || shown?.width != width
      else {
        return
      }

      shown = (text, colors, style, width)

      if field.text?.isSameProgram(as: text) != true {
        field.text = text
      }

      let colored = attributed(text, style: style, width: width)
      let storage = field.textStorage
      storage.beginEditing()
      storage.setAttributedString(colored)
      storage.endEditing()
      field.typingAttributes =
        colored.length > 0 ? colored.attributes(at: 0, effectiveRange: nil) : [:]
    }

    private func attributed(_ text: String, style: Style, width: CGFloat) -> NSAttributedString {
      let colored = colors(of: text, style: style, width: width)
      let string = NSMutableAttributedString(string: text, attributes: colored.base)
      let leading = text.prefix { $0 == " " || $0 == "\t" }.utf16.count

      if leading > 0, colored.spaceKern < 0 {
        string.addAttribute(
          .kern, value: colored.spaceKern, range: NSRange(location: 0, length: leading))
      }

      for (range, color, isComment) in colored.runs {
        string.addAttribute(.foregroundColor, value: color, range: range)

        if isComment {
          string.addAttribute(.font, value: style.font.italic, range: range)
        }
      }

      return string
    }

    private func colors(of text: String, style: Style, width: CGFloat) -> (
      base: [NSAttributedString.Key: Any], runs: [(NSRange, UIColor, Bool)], spaceKern: CGFloat
    ) {
      let column = ("0" as NSString).size(withAttributes: [.font: style.font]).width
      let indent = CodeLineText(text).indent
      let step = CodeIndent.step(
        deepest: max(parent.deepest, indent), column: column,
        across: width == .greatestFiniteMagnitude ? nil : width)
      let paragraph = NSMutableParagraphStyle()
      paragraph.lineBreakMode = .byWordWrapping
      paragraph.lineSpacing = style.rowGap
      paragraph.defaultTabInterval = CGFloat(CodeLineText.tabSize) * column
      paragraph.tabStops = []
      paragraph.headIndent = CodeIndent.rows(indent: indent, step: step, column: column)

      let runs = runs(of: text).compactMap { run in
        run.kind.uiColor.map { (run.range, $0, run.kind == .comment) }
      }

      return (
        [
          .font: style.font, .paragraphStyle: paragraph,
          .foregroundColor: UIColor(resource: .foreground),
        ], runs, step - column
      )
    }

    /// The program's colors for this line, while they spell the field's text: as the learner types,
    /// the field changes before the program colors it again.
    private func runs(of text: String) -> [Run] {
      guard text.isSameProgram(as: parent.tokens.map(\.text).joined()) else {
        return []
      }

      var location = 0

      return parent.tokens.map { token in
        let length = (token.text as NSString).length
        defer { location += length }
        return Run(range: NSRange(location: location, length: length), kind: token.kind)
      }
    }

    struct Run: Equatable {
      let range: NSRange
      let kind: CodeHighlight.Kind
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

    /// The screen colors the edited program and hands this line's colors back, which restyles it.
    func textViewDidChange(_ field: UITextView) {
      parent.text = field.text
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

/// Main's `gluedIndent`: a line never wraps between its indentation and its code, so its first row
/// keeps the start of its first word, which breaks inside itself when it can't fit.
final class CodeLineTextView: UITextView, NSLayoutManagerDelegate {
  var widthChanged: (() -> Void)?
  var onSubmit: (() -> Void)?
  private var laidOutWidth: CGFloat = 0

  init() {
    let storage = NSTextStorage()
    let layout = NSLayoutManager()
    let container = NSTextContainer(size: .zero)
    container.widthTracksTextView = true
    layout.addTextContainer(container)
    storage.addLayoutManager(layout)
    super.init(frame: .zero, textContainer: container)
    layout.delegate = self
    backgroundColor = .clear
    isScrollEnabled = false
    textContainerInset = .zero
    textContainer.lineFragmentPadding = 0
    textContainer.lineBreakMode = .byWordWrapping
    adjustsFontForContentSizeCategory = false
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) {
    fatalError("init(coder:) has not been implemented")
  }

  func layoutManager(
    _ layoutManager: NSLayoutManager, shouldBreakLineByWordBeforeCharacterAt charIndex: Int
  ) -> Bool {
    let indent = textStorage.string.utf16.prefix { $0 == 0x20 || $0 == 0x09 }.count
    return charIndex > indent
  }

  override func layoutSubviews() {
    if bounds.width != laidOutWidth {
      laidOutWidth = bounds.width
      widthChanged?()
    }

    super.layoutSubviews()
  }

  override var keyCommands: [UIKeyCommand]? {
    let run = UIKeyCommand(
      input: "\r", modifierFlags: .command, action: #selector(runProgram))
    run.wantsPriorityOverSystemBehavior = true
    return (super.keyCommands ?? []) + [run]
  }

  @objc private func runProgram() {
    onSubmit?()
  }
}

extension CodeLineText {
  init(_ text: String) {
    self.init([CodeHighlight.Token(kind: .plain, text: text)])
  }
}

extension CodeHighlight.Kind {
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

extension View {
  /// Main's `CodeLine` `room`: a field line as tall as the taller of its own words and `room`, so it
  /// can turn into that line without moving the lines under it. Its number marks only its own rows.
  @ViewBuilder
  func codeLineRoom(_ room: String?, deepest: Int) -> some View {
    if let room {
      ZStack(alignment: .topLeading) {
        self.background {
          GeometryReader { words in
            Color.clear.preference(key: CodeLineWordsHeight.self, value: words.size.height)
          }
        }

        CodeLineField(
          text: .constant(room), isEditing: .constant(false), tokens: [], label: "",
          deepest: deepest, onSubmit: {}
        )
        .disabled(true)
        .hidden()
      }
    } else {
      self
    }
  }
}

/// How tall a field line's own words are when it keeps room for another line, so `CodeLine` marks
/// only their rows.
struct CodeLineWordsHeight: PreferenceKey {
  static let defaultValue: CGFloat? = nil

  static func reduce(value: inout CGFloat?, nextValue: () -> CGFloat?) {
    value = nextValue() ?? value
  }
}
