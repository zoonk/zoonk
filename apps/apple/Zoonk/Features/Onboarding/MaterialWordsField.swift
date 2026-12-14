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
  var paste: ((TextEdit) -> Bool)?
  var pasteImages: (([NSItemProvider]) -> Bool)?
  var onSubmit: (() -> Void)?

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
      ScrollingTextField(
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
