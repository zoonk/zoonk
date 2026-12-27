import SwiftUI

struct FeedbackLine: View {
  let message: LocalizedStringResource
  let value: RichInline
  var color: Color = .mutedForeground
  var labelStyle: TypeStyle = .body.weight(.medium)

  @Environment(\.legibilityWeight) private var legibility

  var body: some View {
    let line = RichInline(localized: message, inserting: [value.isolated]) {
      label in
      label.foregroundColor = color
      label.font = labelStyle.runFont(legibility: legibility)
    }
    RichInlineText(line)
  }

  static func notQuite(_ reason: String) -> FeedbackLine {
    FeedbackLine(
      message: LocalizedStringResource("Not quite: \(placeholder: .object)", table: "Activities"),
      value: LessonRichText.typeset(reason), color: .destructiveText,
      labelStyle: .body.weight(.semibold))
  }
}

/// Main's `MissNote`: why a wrong try was wrong, under a board they go on trying.
struct MissNote: View {
  let explanation: String

  var body: some View {
    Label {
      FeedbackLine.notQuite(explanation)
        .fixedSize(horizontal: false, vertical: true)
    } icon: {
      Image(systemName: "xmark.circle")
        .foregroundStyle(.destructiveText)
    }
    .typeStyle(.body)
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, 14)
    .padding(.vertical, 12)
    .background(Color.destructive.opacity(0.1), in: .rect(cornerRadius: Radius.xl))
    .scrollsIntoSightWhenShown()
  }
}

extension RichInline {
  var isolated: RichInline {
    RichInline(
      text: AttributedString("\u{2068}") + text + AttributedString("\u{2069}"), spoken: said)
  }
}
