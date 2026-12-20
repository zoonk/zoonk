import SwiftUI

extension ActivityRenderer {
  static let shortWriting = ActivityRenderer(
    template: ShortWritingFields.template, answersOnCanvas: true, preview: { _ in true },
    panel: false,
    resultTitle: { _, _ in
      String(
        localized: "Result", table: "Activities",
        comment: "Heading for a written practice result without an observation")
    },
    canvas: { context, fields in
      ShortWritingCanvas(context: context, fields: fields)
    })
}

private struct ShortWritingCanvas: View {
  let context: ActivityCanvasContext
  let fields: ShortWritingFields
  @State private var focused: String?

  private var pairs: [String: String] { context.answer?.pairs ?? [:] }

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      if case .checked = context.phase {
        comparison
        if let note = context.result?.practiceFeedback {
          Text(verbatim: note.explanation).typeStyle(.body)
        } else {
          VStack(alignment: .leading, spacing: 4) {
            Text("Example", tableName: "Activities", comment: "Sample answer for a writing task")
              .typeStyle(.note).foregroundStyle(.mutedForeground)
            ForEach(fields.parts) { part in Text(verbatim: part.sample) }
          }
        }
      } else {
        Text(verbatim: fields.situation)
        VStack(alignment: .leading, spacing: 0) {
          ForEach(fields.parts) { part in
            if !context.preview || part.original != nil {
              Divider()
              VStack(alignment: .leading, spacing: 8) {
                Text(verbatim: part.label).typeStyle(.note).foregroundStyle(.mutedForeground)
                if let original = part.original { Text(verbatim: original) }
                if !context.preview { editor(part) }
              }.padding(.vertical, 12)
            }
          }
          if !context.preview || fields.parts.contains(where: { $0.original != nil }) { Divider() }
        }
        if let answer = context.answer, !fields.complete(answer),
          fields.parts.allSatisfy({
            !(pairs[$0.id] ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
          })
        {
          Text(
            "In your own words", tableName: "Activities",
            comment: "Ask for an original attempt in each field"
          )
          .typeStyle(.note).foregroundStyle(.mutedForeground)
        }
      }
    }.typeStyle(.body)
  }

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
      isFocused: focused == part.id, minHeight: 48)
  }

  private func markedAnswer(_ text: String) -> Text {
    var answer = AttributedString(text)
    if let quote = context.result?.practiceFeedback?.quote, let range = answer.range(of: quote) {
      answer[range].swiftUI.backgroundColor = Color.warning.opacity(0.15)
      answer[range].swiftUI.underlineStyle = .single
    }
    return Text(answer)
  }

  private var comparison: some View {
    let rewrite = fields.parts.contains { $0.original != nil }
    return VStack(alignment: .leading, spacing: 12) {
      if rewrite {
        HStack(spacing: 16) {
          Text("Before", tableName: "Activities", comment: "The original wording before a rewrite")
            .frame(maxWidth: .infinity, alignment: .leading)
          Text("Your answer", tableName: "Activities", comment: "The learner’s submitted work")
            .frame(maxWidth: .infinity, alignment: .leading)
        }.typeStyle(.note).foregroundStyle(.mutedForeground)
      }
      ForEach(fields.parts) { part in
        Divider()
        let single = !rewrite && fields.parts.count == 1
        let layout =
          single
          ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
          : AnyLayout(HStackLayout(alignment: .top, spacing: 16))
        layout {
          Text(verbatim: part.original ?? part.label).typeStyle(single ? .note : .body)
            .foregroundStyle(.mutedForeground).frame(maxWidth: .infinity, alignment: .leading)
          markedAnswer(pairs[part.id] ?? "").typeStyle(.body.weight(.medium))
            .frame(maxWidth: .infinity, alignment: .leading)
        }.accessibilityElement(children: .combine)
      }
      Divider()
    }
  }
}
