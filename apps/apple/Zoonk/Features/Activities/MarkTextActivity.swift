import SwiftUI

extension ActivityRenderer {
  static let markText = ActivityRenderer(
    template: MarkTextFields.template, panel: false,
    expected: { .selection($0.targets) },
    explain: { (checked: ActivityChecked, fields: MarkTextFields) in
      AnyView(MarkTextResults(fields: fields, marked: checked.answer?.ids ?? []))
    },
    canvas: { context, fields in
      MarkTextCanvas(context: context, fields: fields)
    })
}

private struct MarkTextCanvas: View {
  let context: ActivityCanvasContext
  let fields: MarkTextFields
  private var checked: Bool { if case .checked = context.phase { true } else { false } }
  private var marked: [String] { context.answer?.ids ?? [] }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      if let title = fields.title { Text(verbatim: title).typeStyle(.body.weight(.medium)) }
      if let author = fields.author {
        Text(verbatim: author).typeStyle(.note).foregroundStyle(.mutedForeground)
      }
      if context.preview {
        Text(verbatim: fields.excerpt).typeStyle(.markedPassage)
      } else {
        MarkedExcerpt(
          excerpt: fields.excerpt,
          passages: fields.passages.map {
            .init(id: $0.id, isTarget: $0.target != nil, text: $0.text, occurrence: $0.occurrence)
          }, marked: marked, checked: checked, showUnmarked: !checked, toggle: toggle
        ).typeStyle(.markedPassage)
        if context.showsDebrief {
          MarkTextResults(fields: fields, marked: marked)
        } else if fields.targets.count > 1 {
          let count = "\(marked.count.formatted()) / \(fields.targets.count.formatted())"
          Text(verbatim: count).typeStyle(.note.monospacedDigit())
            .foregroundStyle(
              marked.count > fields.targets.count ? Color.destructiveText : .mutedForeground
            )
            .announcesStatus(count)
        }
      }
    }.typeStyle(.body)
  }

  private func toggle(_ id: String) {
    let next =
      marked.contains(id)
      ? marked.filter { $0 != id } : (fields.targets.count == 1 ? [id] : marked + [id])
    context.setAnswer(next.isEmpty ? nil : .selection(next))
  }
}

private struct MarkTextResults: View {
  let fields: MarkTextFields
  let marked: [String]

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      let rows = results
      ForEach(rows) { passage in
        if passage.id != rows.first?.id { Divider() }
        row(passage)
      }
    }.typeStyle(.body)
  }

  private var results: [MarkTextFields.Passage] {
    let targets = fields.passages.filter { $0.target != nil }
    var seen = Set<String?>()
    let groups = targets.map { $0.target?.side }.filter { seen.insert($0).inserted }
    return groups.flatMap { side in targets.filter { $0.target?.side == side } }
      + fields.passages.filter { $0.target == nil && marked.contains($0.id) }
  }

  private func row(_ passage: MarkTextFields.Passage) -> some View {
    let wrong = passage.target == nil
    let missed = !marked.contains(passage.id)
    return AccessibilityStack(alignment: .firstTextBaseline, spacing: 12, stackedSpacing: 4) {
      HStack(alignment: .firstTextBaseline, spacing: 6) {
        Image(systemName: wrong ? "xmark" : missed ? "minus" : "checkmark")
          .foregroundStyle(wrong ? Color.destructiveText : .successText)
          .accessibilityLabel(
            Text("Correct answer", tableName: "Player")
          )
          .accessibilityRemoveTraits(.isSelected)
          .accessibilityHidden(missed || wrong)
        VStack(alignment: .leading, spacing: 2) {
          Text(verbatim: passage.text).typeWeight(.medium)
          if let side = passage.target?.side {
            Text(verbatim: side).typeStyle(.meta).foregroundStyle(.mutedForeground)
          }
        }
      }.layoutPriority(1)
      Spacer(minLength: 0)
      if let reason = passage.target?.reason {
        let prefix = Text(
          "Missed", tableName: "Activities",
          comment: "[unmarked-passage] Legend: a passage the learner should have marked"
        ).foregroundStyle(.mutedForeground)
        Group {
          if missed { Text("\(prefix) · \(Text(verbatim:reason))") } else { Text(verbatim: reason) }
        }.multilineTextAlignment(.trailing)
      } else {
        Text(
          "Wrong mark", tableName: "Activities",
          comment: "Legend entry: a passage the learner marked by mistake.")
      }
    }.accessibilityElement(children: .combine)
  }
}
