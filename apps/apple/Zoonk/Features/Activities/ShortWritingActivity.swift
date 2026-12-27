import SwiftUI

extension ActivityRenderer {
  static let shortWriting = ActivityRenderer(
    template: ShortWritingFields.template, answersOnCanvas: true,
    panel: false,
    canvas: { context, fields in
      ShortWritingCanvas(context: context, fields: fields)
    })
}

private struct ShortWritingCanvas: View {
  let context: ActivityCanvasContext
  let fields: ShortWritingFields
  @State private var focused: String?
  @Environment(\.scrollIntoView) private var scrollIntoView
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  private var pairs: [String: String] { context.answer?.pairs ?? [:] }

  private var isFilled: Bool {
    fields.parts.allSatisfy {
      !(pairs[$0.id] ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      ForEach(fields.parts) { part in
        VStack(alignment: .leading, spacing: 8) {
          if let original = part.original {
            Text(verbatim: original)
              .strikethrough()
              .foregroundStyle(.mutedForeground)
              .padding(.horizontal, 12)
              .padding(.vertical, 8)
              .background(.muted, in: .rect(cornerRadius: Radius.xl, style: .continuous))
          }
          Text(verbatim: part.label).typeStyle(.note).foregroundStyle(.mutedForeground)
            .accessibilityHidden(true)
          if context.phase.isChecked { sent(part) } else { editor(part) }
        }
      }

      if !context.phase.isChecked, isFilled, let answer = context.answer, !fields.complete(answer) {
        Text(
          "In your own words", tableName: "Activities",
          comment: "Ask for an original attempt in each field"
        )
        .typeStyle(.note).foregroundStyle(.mutedForeground)
      }
    }
    .typeStyle(.reading)
    .toolSaid(
      context.result.map { result in
        .feedback(
          result.practiceFeedback, sample: fields.parts.map(\.sample).joined(separator: "\n\n"))
      }
    )
    // The field in use, not the canvas's end, shows over the keyboard, the bar and its note.
    .onReceive(Self.keyboardShown) { _ in
      if let focused { scrollIntoView(Self.fieldId(focused), reduceMotion: reduceMotion) }
    }
  }

  private static let keyboardShown = NotificationCenter.default.publisher(
    for: UIResponder.keyboardDidShowNotification)

  /// Three lines, so there's room to see it's a text and not a word.
  private static let fieldHeight: CGFloat = 96

  private static func fieldId(_ part: String) -> String { "writing-\(part)" }

  private func editor(_ part: ShortWritingFields.Part) -> some View {
    let text = Binding<String>(
      get: { pairs[part.id] ?? "" },
      set: { value in
        var updated = pairs
        updated[part.id] = value
        context.setAnswer(.assignment(updated))
      })
    return MultilineTextField(
      text: text, limit: ShortWritingFields.limit, label: Text(verbatim: part.label),
      isFocused: Binding(
        get: { focused == part.id },
        set: { active in
          if active { focused = part.id } else if focused == part.id { focused = nil }
        })
    )
    .padding(.horizontal, 12).padding(.vertical, 8).fieldBorder(
      isFocused: focused == part.id, minHeight: Self.fieldHeight
    )
    .id(Self.fieldId(part.id))
  }

  /// The text stays where it was written, in the room its field had.
  private func sent(_ part: ShortWritingFields.Part) -> some View {
    let text = pairs[part.id] ?? ""

    return Text(context.result?.markedWords(text) ?? AttributedString(text))
      .frame(maxWidth: .infinity, minHeight: Self.fieldHeight - 16, alignment: .topLeading)
      .padding(.horizontal, 12)
      .padding(.vertical, 8)
      .overlay {
        RoundedRectangle(cornerRadius: Radius.xl, style: .continuous).strokeBorder(Color(.border))
      }
      .accessibilityLabel(Text(verbatim: "\(part.label), \(text)"))
  }
}
