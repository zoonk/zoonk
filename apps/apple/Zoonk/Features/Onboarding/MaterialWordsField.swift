import SwiftUI
import UIKit

/// The words of a box that takes material or carries it to Start: capped at `limit`, with the
/// count near it, and the prompt over them while they're empty. Their last line is their last text
/// baseline, so a button beside them can sit level with it.
struct MaterialWords: View {
  @Binding var text: String
  @Binding var isFocused: Bool
  var limit = SentGoal.promptLimit
  let prompt: Text
  let label: Text
  var style = TypeStyle.body
  var maxLines = 6
  var returnKey = UIReturnKeyType.go
  /// While what they went with waits: still read and focused, but neither typed nor pasted into.
  var isReadOnly = false
  let paste: (TextEdit) -> Bool
  var pasteImages: (([NSItemProvider]) -> Bool)?
  let onSubmit: () -> Void

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility

  var body: some View {
    let descender = style.uiFont(dynamicTypeSize: dynamicTypeSize, legibility: legibility)
      .descender

    FittedTextInput(text: $text, limit: limit, axis: .vertical, growsWithText: true) {
      text, selection in
      field(text: text, selection: selection)
    }
    .accessibilityLabel(label)
    .alignmentGuide(.lastTextBaseline) { $0[.bottom] + descender }
  }

  /// The prompt takes its own lines while the words are empty, so a long example wraps as main's
  /// does instead of being cut off at the field's one line.
  private func field(text: Binding<String>, selection: Binding<TextSelection?>) -> some View {
    ZStack(alignment: .topLeading) {
      MaterialWordsField(
        text: text, selection: selection, isFocused: $isFocused, style: style,
        returnKey: returnKey, maxLines: maxLines, isReadOnly: isReadOnly, paste: paste,
        pasteImages: pasteImages, onSubmit: onSubmit
      )

      if text.wrappedValue.isEmpty {
        prompt
          .typeStyle(style)
          .foregroundStyle(.mutedForeground)
          .fixedSize(horizontal: false, vertical: true)
          .allowsHitTesting(false)
          .accessibilityHidden(true)
      }
    }
  }
}

/// The material box's words, in UIKit's text view: SwiftUI's field says neither what a paste held
/// nor what it replaced, and takes no pasted image. A paste goes to `paste` first, as the edit it
/// would make; true keeps it out of the words, and so is text the keyboard puts in whole. A pasted
/// image goes to `pasteImages`. Return runs
/// `onSubmit`, and the field grows with its text up to `maxLines`, then scrolls. Drawn inside
/// `FittedTextInput`, which keeps it to its limit and shows the count.
struct MaterialWordsField: UIViewRepresentable {
  @Binding var text: String
  @Binding var selection: TextSelection?
  @Binding var isFocused: Bool
  let style: TypeStyle
  var returnKey = UIReturnKeyType.go
  var maxLines = 6
  var isReadOnly = false
  let paste: (TextEdit) -> Bool
  var pasteImages: (([NSItemProvider]) -> Bool)?
  let onSubmit: () -> Void

  func makeCoordinator() -> Coordinator {
    Coordinator(self)
  }

  func makeUIView(context: Context) -> PastingTextView {
    let field = PastingTextView()
    field.delegate = context.coordinator
    field.backgroundColor = .clear
    field.textContainerInset = .zero
    field.textContainer.lineFragmentPadding = 0
    field.setContentHuggingPriority(.defaultLow, for: .horizontal)
    field.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
    return field
  }

  func updateUIView(_ field: PastingTextView, context: Context) {
    let coordinator = context.coordinator
    coordinator.parent = self
    coordinator.isUpdating = true
    defer { coordinator.isUpdating = false }

    let attributes = attributes(context.environment)
    coordinator.attributes = attributes
    field.typingAttributes = attributes
    field.tintColor = UIColor(resource: .foreground)
    field.returnKeyType = returnKey
    // Read-only refuses each change instead of turning editing off, which would drop the focus.
    field.isEditable = context.environment.isEnabled
    field.isReadOnly = isReadOnly
    field.onPaste = { [weak coordinator, weak field] pasted, range in
      coordinator?.paste(pasted, replacing: range, in: field?.text ?? "") ?? false
    }
    field.onPasteImages = pasteImages

    let look = Look(
      size: context.environment.dynamicTypeSize, legibility: context.environment.legibilityWeight)
    let replaced = field.text != text || coordinator.shownLook != look
    if replaced {
      // Set from outside, such as text put back or an example picked: the caret goes after it.
      field.attributedText = NSAttributedString(string: text, attributes: attributes)
      coordinator.shownLook = look
      field.invalidateIntrinsicContentSize()
    }

    // Only with words set from outside, such as typing cut to the limit, and only a caret set from
    // outside too: the field's own last caret belongs to the words it replaced.
    if replaced, let range = selection.flatMap({ Self.range($0, in: text) }),
      range != coordinator.reported
    {
      field.selectedRange = range
    }

    // After this update: changing the first responder during it loops SwiftUI's graph.
    if isFocused != field.isFirstResponder {
      Task { @MainActor [isFocused] in
        if isFocused {
          field.becomeFirstResponder()
        } else {
          field.resignFirstResponder()
        }
      }
    }
  }

  func sizeThatFits(_ proposal: ProposedViewSize, uiView field: PastingTextView, context: Context)
    -> CGSize?
  {
    let width = proposal.width ?? field.bounds.width
    let font = context.coordinator.attributes[.font] as? UIFont
    let rows = CGFloat(maxLines)
    let rowGap = style.rowGap(context.environment.dynamicTypeSize)
    let most = (font?.lineHeight ?? 20) * rows + rowGap * (rows - 1)
    let fitting = field.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude))

    return CGSize(width: width, height: min(ceil(fitting.height), ceil(most)))
  }

  private func attributes(_ environment: EnvironmentValues) -> [NSAttributedString.Key: Any] {
    let font = style.uiFont(
      dynamicTypeSize: environment.dynamicTypeSize, legibility: environment.legibilityWeight)
    let paragraph = NSMutableParagraphStyle()
    paragraph.lineSpacing = style.rowGap(environment.dynamicTypeSize)

    return [
      .font: font, .paragraphStyle: paragraph, .kern: style.tracking * font.pointSize,
      .foregroundColor: UIColor(resource: .foreground),
    ]
  }

  fileprivate static func range(_ selection: TextSelection, in text: String) -> NSRange? {
    guard case .selection(let range) = selection.indices, range.upperBound <= text.endIndex else {
      return nil
    }

    return NSRange(range, in: text)
  }

  /// What the words are drawn at, to draw them again when it changes.
  struct Look: Equatable {
    let size: DynamicTypeSize
    let legibility: LegibilityWeight?
  }

  @MainActor
  final class Coordinator: NSObject, UITextViewDelegate {
    var parent: MaterialWordsField
    var attributes: [NSAttributedString.Key: Any] = [:]
    var shownLook: Look?
    var isUpdating = false
    /// The field's last caret as reported to the binding.
    var reported: NSRange?
    /// Between a change's start and its text being reported: its caret is reported after it.
    var isChanging = false

    init(_ parent: MaterialWordsField) {
      self.parent = parent
    }

    /// What the paste would make of the words: the range it replaces and what it holds.
    func paste(_ pasted: String, replacing range: NSRange, in words: String) -> Bool {
      guard let replaced = Range(range, in: words) else {
        return false
      }

      return parent.paste(TextEdit(words, replacing: replaced, with: pasted))
    }

    func textView(
      _ field: UITextView, shouldChangeTextIn range: NSRange, replacementText typed: String
    ) -> Bool {
      if parent.isReadOnly {
        return false
      }

      if typed.count > 1, field.markedTextRange == nil,
        (field as? PastingTextView)?.isPasting != true, let text = field.text,
        paste(typed, replacing: range, in: text)
      {
        // Text the keyboard put in whole, such as its own paste suggestion, is taken as a paste.
        return false
      }

      guard typed == "\n" else {
        isChanging = true
        return true
      }

      parent.onSubmit()
      return false
    }

    /// The text first, then its caret, so the caret is never read against the text before it.
    func textViewDidChange(_ field: UITextView) {
      isChanging = false
      parent.text = field.text
      report(field)
      field.invalidateIntrinsicContentSize()
    }

    func textViewDidChangeSelection(_ field: UITextView) {
      guard !isChanging else {
        return
      }

      report(field)
    }

    private func report(_ field: UITextView) {
      guard !isUpdating, let text = field.text,
        let range = Range(field.selectedRange, in: text)
      else {
        return
      }

      reported = field.selectedRange
      parent.selection =
        range.isEmpty
        ? TextSelection(insertionPoint: range.lowerBound) : TextSelection(range: range)
    }

    func textViewDidBeginEditing(_ field: UITextView) {
      if !parent.isFocused {
        parent.isFocused = true
      }
    }

    func textViewDidEndEditing(_ field: UITextView) {
      if parent.isFocused {
        parent.isFocused = false
      }
    }
  }
}

/// A text view that hands a paste to its owner before taking it, with the range it replaces, and
/// takes a pasted image when its owner does. While read-only it stays focused and selectable but
/// offers nothing that would change its text.
final class PastingTextView: UITextView {
  var onPaste: ((String, NSRange) -> Bool)?
  var onPasteImages: (([NSItemProvider]) -> Bool)?
  var isReadOnly = false
  /// While a paste its owner left in the words goes in, so it isn't judged again.
  private(set) var isPasting = false

  private static let edits: Set<Selector> = [
    #selector(cut(_:)), #selector(paste(_:)), #selector(pasteAndMatchStyle(_:)),
    #selector(delete(_:)), #selector(toggleBoldface(_:)), #selector(toggleItalics(_:)),
    #selector(toggleUnderline(_:)),
  ]

  override func canPerformAction(_ action: Selector, withSender sender: Any?) -> Bool {
    if isReadOnly, Self.edits.contains(action) {
      return false
    }

    if action == #selector(paste(_:)), onPasteImages != nil, isEditable,
      UIPasteboard.general.hasImages
    {
      return true
    }

    return super.canPerformAction(action, withSender: sender)
  }

  override func insertText(_ text: String) {
    if !isReadOnly {
      super.insertText(text)
    }
  }

  override func deleteBackward() {
    if !isReadOnly {
      super.deleteBackward()
    }
  }

  override func replace(_ range: UITextRange, withText text: String) {
    if !isReadOnly {
      super.replace(range, withText: text)
    }
  }

  override func setMarkedText(_ markedText: String?, selectedRange: NSRange) {
    if !isReadOnly {
      super.setMarkedText(markedText, selectedRange: selectedRange)
    }
  }

  override func setAttributedMarkedText(
    _ markedText: NSAttributedString?, selectedRange: NSRange
  ) {
    if !isReadOnly {
      super.setAttributedMarkedText(markedText, selectedRange: selectedRange)
    }
  }

  override func replace(_ range: UITextRange, withAttributedText text: NSAttributedString) {
    if !isReadOnly {
      super.replace(range, withAttributedText: text)
    }
  }

  /// Undo while read-only would change nothing yet spend the learner's history.
  override var undoManager: UndoManager? {
    isReadOnly ? nil : super.undoManager
  }

  override func paste(_ sender: Any?) {
    guard isEditable, !isReadOnly else {
      return
    }

    let board = UIPasteboard.general

    if board.hasStrings, let pasted = board.string {
      if onPaste?(pasted, selectedRange) == true {
        return
      }
    } else if board.hasImages, let onPasteImages, onPasteImages(board.itemProviders) {
      return
    }

    isPasting = true
    defer { isPasting = false }
    super.paste(sender)
  }
}
