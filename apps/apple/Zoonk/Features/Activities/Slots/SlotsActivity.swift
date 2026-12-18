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

/// Main's `SlotsActivity`: a sentence built from a lead and one card per slot. Checked, each slot
/// marks the card of the accepted completion closest to the learner's.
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

          ForEach(slot.cards) { card in
            let isPicked = picks.contains(card.id)
            let isRight = correction.contains(card.id)

            Button {
              choose(card.id, at: index)
            } label: {
              VStack(alignment: .leading, spacing: 2) {
                // A missed card's words turn semibold once checked; the room for them is kept
                // from the start, so a check moves nothing on the board.
                ZStack(alignment: .topLeading) {
                  LessonRichText(card.text).fontWeight(.semibold).hidden()
                  LessonRichText(card.text)
                }
                if let citation = card.citation {
                  Text(verbatim: citation)
                    .typeStyle(.meta)
                    .foregroundStyle(.mutedForeground)
                }
              }
            }
            .buttonStyle(
              ActivityTileStyle(
                mark: mark(isPicked: isPicked, isRight: isRight), reservesMark: true)
            )
            .disabled(isChecked)
            .accessibilityAddTraits(isPicked ? .isSelected : [])
          }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text(verbatim: slot.label))
      }
    }
  }

  /// Main's sentence: the lead, then each slot's card in medium weight over a dashed line, or the dashed line
  /// alone while it's empty.
  private var sentence: some View {
    let picked = fields.slots.map { $0.picked(in: picks)?.text }
    var sentence = AttributedString(fields.lead)

    for text in picked {
      var part = AttributedString(text ?? String(repeating: "\u{2007}", count: 8))
      part.underlineStyle = Text.LineStyle(pattern: .dash, color: Color(.mutedForeground))
      if text != nil {
        part.font = TypeStyle.body.weight(.medium).runFont(legibility: legibility)
      }
      sentence += AttributedString(" ") + part
    }

    return Text(sentence)
      .typeStyle(.body)
      .lineSpacing(6)
      .frame(maxWidth: .infinity, alignment: .leading)
      .announcesStatus(
        picked.allSatisfy { $0 != nil } ? picked.compactMap { $0 }.joined(separator: " ") : nil)
  }

  private func mark(isPicked: Bool, isRight: Bool) -> ActivityTileMark {
    if isChecked {
      return isRight ? .right : isPicked ? .wrong : .plain
    }

    return isPicked ? .selected : .plain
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
