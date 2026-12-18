import SwiftUI
import UIKit

/// The words of a box that takes material or carries it to Start. Their last line is their last text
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

    MultilineTextField(
      text: $text, limit: limit, lines: 1...maxLines, prompt: prompt, label: label,
      isFocused: $isFocused, returnKey: returnKey, isReadOnly: isReadOnly, paste: paste,
      pasteImages: pasteImages, onSubmit: onSubmit
    )
    .environment(\.typeStyle, style)
    .alignmentGuide(.lastTextBaseline) { $0[.bottom] + descender }
  }
}
