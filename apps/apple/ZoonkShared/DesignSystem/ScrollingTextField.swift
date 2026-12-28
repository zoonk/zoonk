import SwiftUI
import UIKit

/// A multiline editor that fills the available height, grows through `lines`, or grows with its words
/// in a page that scrolls. When it scrolls its words, the fade follows both a drag and a caret moved
/// by the keyboard.
struct ScrollingTextField: UIViewRepresentable {
  @Binding var text: String
  @Binding var selection: TextSelection?
  /// Without one, the field's focus is its `.focused(_:)`'s alone.
  var isFocused: Binding<Bool>?
  let style: TypeStyle
  var returnKey = UIReturnKeyType.default
  var lines: ClosedRange<Int>?
  /// In a page that scrolls: the field grows with its words from this height instead of scrolling
  /// them, so the page is the one thing that scrolls and UIKit keeps the caret above the keyboard
  /// and the bar.
  var growsFrom: CGFloat?
  var isReadOnly = false
  var paste: ((TextEdit) -> Bool)?
  var pasteImages: (([NSItemProvider]) -> Bool)?
  var onSubmit: (() -> Void)?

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
    field.autocorrectionType = context.environment.autocorrectionDisabled ? .no : .default
    field.isScrollEnabled = growsFrom == nil
    // A field that fills its page has no scroll around it to swipe the keyboard away with, and its
    // Return is a line break.
    let fillsPage = growsFrom == nil && lines == nil
    field.keyboardDismissMode = fillsPage ? .interactive : .none
    field.alwaysBounceVertical = fillsPage
    // Read-only refuses each change instead of turning editing off, which would drop the focus. A
    // focused field turns editing off after this update, since that drops the focus too.
    let isEnabled = context.environment.isEnabled
    coordinator.isEnabled = isEnabled
    if isEnabled || !field.isFirstResponder {
      field.isEditable = isEnabled
    }
    field.isReadOnly = isReadOnly
    field.onPaste = paste.map { _ in
      { [weak coordinator, weak field] pasted, range in
        coordinator?.paste(pasted, replacing: range, in: field?.text ?? "") ?? false
      }
    }
    field.onPasteImages = pasteImages

    let look = Look(
      style: style, size: context.environment.dynamicTypeSize,
      legibility: context.environment.legibilityWeight)
    if field.text == text {
      coordinator.isAhead = false
    }
    if coordinator.isAhead {
      coordinator.settle(field)
    }
    if coordinator.shownLook != look {
      coordinator.shownLook = look
      show(coordinator.isAhead ? field.text : text, in: field, coordinator)
    } else if !coordinator.isAhead, field.text != text {
      show(text, in: field, coordinator)
    }

    // After this update: changing the first responder during it loops SwiftUI's graph. A tap can
    // focus the field in between, so it reads what's wanted by then. Turning editing off above drops
    // the focus where SwiftUI ignores the change, so it's told here, or the field would take the
    // focus back once enabled.
    if !isEnabled, field.isEditable {
      Task { @MainActor in
        guard !coordinator.isEnabled else { return }
        field.isEditable = false
        coordinator.parent.isFocused?.wrappedValue = false
      }
    } else if let isFocused, isFocused.wrappedValue != field.isFirstResponder {
      Task { @MainActor in
        if !field.isEditable {
          coordinator.parent.isFocused?.wrappedValue = false
        } else if coordinator.parent.isFocused?.wrappedValue == true {
          field.becomeFirstResponder()
        } else {
          field.resignFirstResponder()
        }
      }
    }
  }

  /// Words set from outside, such as text put back, an example picked or typing cut to the limit:
  /// the caret goes after them, or where it was set from outside too. It stays before the same words
  /// when they still come last, such as with more put in above where somebody is writing.
  private func show(_ words: String, in field: PastingTextView, _ coordinator: Coordinator) {
    let after = (field.text as NSString).substring(from: NSMaxRange(field.selectedRange))
    field.attributedText = NSAttributedString(string: words, attributes: coordinator.attributes)
    field.invalidateIntrinsicContentSize()

    if let range = selection.flatMap({ Self.range($0, in: words) }), range != coordinator.reported {
      field.selectedRange = range
    } else if !after.isEmpty, (words as NSString).hasSuffix(after) {
      let caret = (words as NSString).length - (after as NSString).length
      field.selectedRange = NSRange(location: caret, length: 0)
    }
  }

  func sizeThatFits(_ proposal: ProposedViewSize, uiView field: PastingTextView, context: Context)
    -> CGSize?
  {
    guard let width = proposal.width, let font = context.coordinator.attributes[.font] as? UIFont
    else { return nil }
    if let growsFrom {
      let height = field.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude)).height
      return CGSize(width: width, height: max(growsFrom, ceil(height)))
    }
    let gap = style.rowGap(context.environment.dynamicTypeSize)
    let line = font.lineHeight + gap
    let available = proposal.height ?? .infinity
    let rows = max(1, floor((available + gap) / line))
    if let lines {
      let height = field.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude)).height
      let least = CGFloat(lines.lowerBound) * line - gap
      let most = min(rows, CGFloat(lines.upperBound)) * line - gap
      return CGSize(width: width, height: ceil(min(max(height, least), most)))
    }
    guard available.isFinite else { return nil }
    return CGSize(width: width, height: min(available, ceil(rows * line - gap)))
  }

  private func attributes(_ environment: EnvironmentValues) -> [NSAttributedString.Key: Any] {
    let font = style.uiFont(
      environment.dynamicTypeSize, legibility: environment.legibilityWeight)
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
    let style: TypeStyle
    let size: DynamicTypeSize
    let legibility: LegibilityWeight?
  }

  @MainActor
  final class Coordinator: NSObject, UITextViewDelegate {
    var parent: ScrollingTextField
    var attributes: [NSAttributedString.Key: Any] = [:]
    var shownLook: Look?
    var isUpdating = false
    var isEnabled = true
    /// The field's last caret as reported to the binding.
    var reported: NSRange?
    /// Between a change's start and its text being reported: its caret is reported after it.
    var isChanging = false
    /// The field holds an edit SwiftUI hasn't handed back yet.
    var isAhead = false
    private var edits = 0

    init(_ parent: ScrollingTextField) {
      self.parent = parent
    }

    /// A screen that draws in several passes, such as one inside a `GeometryReader`, hands the field
    /// the words from before an edit and then the edit. Taking the first would undo what was typed,
    /// so words that differ are taken only if they still do once the passes end.
    func settle(_ field: PastingTextView) {
      let edit = edits
      Task { @MainActor [weak self, weak field] in
        guard let self, let field, isAhead, edits == edit else { return }
        isAhead = false
        guard field.text != parent.text else { return }
        isUpdating = true
        defer { isUpdating = false }
        parent.show(parent.text, in: field, self)
      }
    }

    /// What the paste would make of the words: the range it replaces and what it holds.
    func paste(_ pasted: String, replacing range: NSRange, in words: String) -> Bool {
      guard let paste = parent.paste, let replaced = Range(range, in: words) else {
        return false
      }

      return paste(TextEdit(words, replacing: replaced, with: pasted))
    }

    func textView(
      _ field: UITextView, shouldChangeTextIn range: NSRange, replacementText typed: String
    ) -> Bool {
      if parent.isReadOnly {
        return false
      }

      if parent.paste != nil, typed.count > 1, field.markedTextRange == nil,
        (field as? PastingTextView)?.isPasting != true, let text = field.text,
        paste(typed, replacing: range, in: text)
      {
        // Text the keyboard put in whole, such as its own paste suggestion, is taken as a paste.
        return false
      }

      guard typed == "\n", let submit = parent.onSubmit else {
        isChanging = true
        return true
      }

      submit()
      return false
    }

    /// The text first, then its caret, so the caret is never read against the text before it.
    func textViewDidChange(_ field: UITextView) {
      isChanging = false
      isAhead = true
      edits += 1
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
      if parent.isFocused?.wrappedValue == false {
        parent.isFocused?.wrappedValue = true
      }
    }

    func textViewDidEndEditing(_ field: UITextView) {
      if parent.isFocused?.wrappedValue == true {
        parent.isFocused?.wrappedValue = false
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

  private let fade = CAGradientLayer()
  private var grownHeight: CGFloat = 0

  override func layoutSubviews() {
    super.layoutSubviews()
    keepCaretInViewAsItGrows()
    let above = contentOffset.y > 1
    let below = contentSize.height - bounds.maxY > 1
    guard bounds.height > 0, above || below else {
      layer.mask = nil
      return
    }

    let edge = min(1.0 / 3, 40 / bounds.height)
    let ink = UIColor.black.cgColor
    let clear = UIColor.clear.cgColor
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    fade.frame = bounds
    fade.colors = [above ? clear : ink, ink, ink, below ? clear : ink]
    fade.locations = [0, NSNumber(value: edge), NSNumber(value: 1 - edge), 1]
    layer.mask = fade
    CATransaction.commit()
  }

  /// A field takes its new height a layout after the edit that asked for it, while UIKit brought the
  /// caret into view with the old one: a new last line would stay under the bar or the keyboard
  /// until the next keystroke. One that also scrolls its own words never asks the page to scroll.
  private func keepCaretInViewAsItGrows() {
    defer { grownHeight = bounds.height }
    guard bounds.height > grownHeight, grownHeight > 0, isFirstResponder,
      let caret = selectedTextRange?.end
    else { return }
    let line = caretRect(for: caret)
    guard isScrollEnabled else { return scrollRectToVisible(line, animated: false) }

    var above = superview
    while let view = above, !(view is UIScrollView) { above = view.superview }
    // With the box's edge under its last line.
    (above as? UIScrollView)?.scrollRectToVisible(
      convert(line.insetBy(dx: 0, dy: -16), to: above), animated: false)
  }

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

    if let onPaste, board.hasStrings, let pasted = board.string {
      if onPaste(pasted, selectedRange) {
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
