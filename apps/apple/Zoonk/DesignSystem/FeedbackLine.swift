import SwiftUI

struct FeedbackLine: View {
  let message: LocalizedStringResource
  let value: RichInline
  var color: Color = .mutedForeground
  var labelStyle: TypeStyle = .body.weight(.medium)

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility

  var body: some View {
    let line = RichInline(localized: message, inserting: [value.isolated]) {
      label in
      label.foregroundColor = color
      label.font = labelStyle.runFont(dynamicTypeSize, legibility: legibility)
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

extension RichInline {
  var isolated: RichInline {
    RichInline(
      text: AttributedString("\u{2068}") + text + AttributedString("\u{2069}"), spoken: said)
  }
}
