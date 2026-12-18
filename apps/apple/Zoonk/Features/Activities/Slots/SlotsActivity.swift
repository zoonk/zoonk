import SwiftUI

extension ActivityRenderer {
  static let slots = ActivityRenderer(
    template: "slots",
    grade: { content, answer in
      guard answer.kind == "selection", let ids = answer.ids,
        let fields = try? content.fields(as: SlotsFields.self)
      else {
        return false
      }

      return fields.accepts(ids)
    },
    isBare: true,
    explain: { (checked: ActivityChecked, fields: SlotsFields) in
      AnyView(SlotsExplain(fields: fields, ids: checked.answer?.ids ?? []))
    },
    canvas: { context, fields in
      SlotsCanvas(fields: fields, context: context)
    }
  )
}

/// Main's `SlotsActivity`: a sentence built from a lead and one card per slot, each pick in its
/// blank. A slot's cards are the lesson's answer rows, with no number keys since a screen holds
/// several groups. Checked, each slot marks the card of the accepted completion closest to the
/// learner's.
private struct SlotsCanvas: View {
  let fields: SlotsFields
  let context: ActivityCanvasContext

  @ActivityState private var picks: [String]
  @Environment(\.legibilityWeight) private var legibility

  init(fields: SlotsFields, context: ActivityCanvasContext) {
    self.fields = fields
    self.context = context

    let solution = fields.solutions.first ?? []
    let start = fields.slots.map { slot in
      slot.initial ?? (context.phase == .explore ? slot.picked(in: solution)?.id : nil) ?? ""
    }
    _picks = ActivityState(wrappedValue: context.answer?.ids ?? start, "picks")
  }

  private var isChecked: Bool {
    if case .checked = context.phase { true } else { false }
  }

  var body: some View {
    let correction = isChecked ? fields.closest(to: picks) : []

    VStack(alignment: .leading, spacing: 16) {
      sentence

      ForEach(Array(fields.slots.enumerated()), id: \.offset) { index, slot in
        VStack(alignment: .leading, spacing: 6) {
          Text(verbatim: slot.label)
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)

          VStack(spacing: 8) {
            ForEach(slot.cards) { card in
              AnswerOption(
                isPicked: picks.contains(card.id),
                result: result(card.id, correction: correction), isLocked: isChecked,
                text: LessonRichText.typeset(card.text),
                detail: card.citation.map { RichInline(text: AttributedString($0)) }
              ) {
                choose(card.id, at: index)
              }
            }
          }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text(verbatim: slot.label))
      }
    }
  }

  /// Main's sentence: the lead with each slot's pick in its blank, in medium weight over a dashed
  /// line, or the dashed line alone while it's empty; after the lead when it marks no blanks.
  private var sentence: some View {
    let picked = fields.slots.map { $0.picked(in: picks)?.text }
    var line = RichInline(text: AttributedString())

    if let parts = fields.leadParts {
      for (index, part) in parts.enumerated() {
        line += LessonRichText.typeset(part)
        if index < picked.count { line += blank(picked[index]) }
      }
    } else {
      line = LessonRichText.typeset(fields.lead)
      for text in picked { line += RichInline(text: AttributedString(" ")) + blank(text) }
    }

    return RichInlineText(line)
      .typeStyle(.body)
      .lineSpacing(6)
      .frame(maxWidth: .infinity, alignment: .leading)
      .announcesStatus(
        picked.allSatisfy { $0 != nil }
          ? picked.compactMap { $0.map { LessonRichText.typeset($0).said } }.joined(separator: " ")
          : nil)
  }

  private func blank(_ text: String?) -> RichInline {
    var part =
      text.map { LessonRichText.typeset($0) }
      ?? RichInline(text: AttributedString(String(repeating: "\u{2007}", count: 8)))
    part.text.underlineStyle = Text.LineStyle(pattern: .dash, color: Color(.mutedForeground))

    if text != nil {
      let medium = TypeStyle.body.weight(.medium).runFont(legibility: legibility)
      for run in part.text.runs
      where !InlineCode.isCode(run.inlinePresentationIntent) && run[LessonMath.Style.self] == nil {
        part.text[run.range][AttributeScopes.SwiftUIAttributes.FontAttribute.self] = medium
      }
    }

    return part
  }

  private func result(_ id: String, correction: [String]) -> AnswerOptionResult? {
    guard isChecked else { return nil }
    if correction.contains(id) { return .right }
    return picks.contains(id) ? .wrong : nil
  }

  private func choose(_ id: String, at index: Int) {
    var next = fields.slots.map { $0.picked(in: picks)?.id ?? "" }
    next[index] = id
    picks = next
    context.setAnswer(next.allSatisfy { !$0.isEmpty } ? .selection(next) : nil)
  }
}

/// Main's `SlotsExplain`: why each picked card holds or doesn't.
private struct SlotsExplain: View {
  let fields: SlotsFields
  let ids: [String]

  var body: some View {
    ActivityExplainLines {
      ForEach(Array(fields.slots.enumerated()), id: \.offset) { _, slot in
        if let card = slot.picked(in: ids) {
          ActivityExplainLine {
            LessonRichText(card.text)
          } note: {
            LessonRichText(card.why)
          }
        }
      }
    }
  }
}
