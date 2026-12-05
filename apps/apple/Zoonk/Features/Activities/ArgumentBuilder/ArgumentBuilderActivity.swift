import SwiftUI

extension ActivityRenderer {
  static let argumentBuilder = ActivityRenderer(
    template: "argumentBuilder",
    grade: ActivityExpectedAnswer.grader(ArgumentFields.self) { .selection($0.strongIds) },
    explain: { (checked: ActivityChecked, fields: ArgumentFields) in
      AnyView(ArgumentBuilderExplain(fields: fields, ids: checked.answer?.ids ?? []))
    },
    canvas: { context, fields in
      ArgumentBuilderCanvas(fields: fields, context: context)
    }
  )
}

struct ArgumentFields: Decodable, Hashable, Sendable {
  struct Quote: Decodable, Hashable, Sendable, Identifiable {
    let citation: String
    let id: String
    let isStrong: Bool
    let quote: String
    let why: String
  }

  struct Reasoning: Decodable, Hashable, Sendable, Identifiable {
    let id: String
    let isStrong: Bool
    let text: String
    let why: String
  }

  let claim: String
  let evidence: [Quote]
  let reasoning: [Reasoning]

  var strongIds: [String] {
    evidence.filter(\.isStrong).map(\.id) + reasoning.filter(\.isStrong).map(\.id)
  }
}

private struct ArgumentBuilderCanvas: View {
  private enum Part: String {
    case evidence, reasoning
  }

  let fields: ArgumentFields
  let context: ActivityCanvasContext

  @ActivityState private var evidenceId: String?
  @ActivityState private var reasoningId: String?
  @State private var targetedPart: Part?

  init(fields: ArgumentFields, context: ActivityCanvasContext) {
    self.fields = fields
    self.context = context

    let ids = context.answer?.ids ?? []
    _evidenceId = ActivityState(
      wrappedValue: fields.evidence.first { ids.contains($0.id) }?.id, "evidenceId")
    _reasoningId = ActivityState(
      wrappedValue: fields.reasoning.first { ids.contains($0.id) }?.id, "reasoningId")
  }

  private var isChecked: Bool {
    if case .checked = context.phase { true } else { false }
  }

  private var openPart: Part? {
    if evidenceId == nil {
      return .evidence
    }

    return reasoningId == nil ? .reasoning : nil
  }

  var body: some View {
    let quote = fields.evidence.first { $0.id == evidenceId }
    let reasoning = fields.reasoning.first { $0.id == reasoningId }

    VStack(alignment: .leading, spacing: 16) {
      VStack(alignment: .leading, spacing: 8) {
        VStack(alignment: .leading, spacing: 2) {
          Text("Claim", tableName: "Activities", comment: "The claim an argument is built for")
            .typeStyle(.meta.weight(.semibold))
            .foregroundStyle(.mutedForeground)
          LessonRichText(fields.claim)
            .typeWeight(.medium)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(Color.vizAccent.opacity(0.15), in: .rect(cornerRadius: Radius.option))
        .accessibilityElement(children: .combine)

        slot(
          .evidence,
          label: Text(
            "Evidence", tableName: "Activities",
            comment: "Label of the argument's part that backs the claim with a quote from a source"),
          hint: Text(
            "Pick or drag the quote that best supports the claim", tableName: "Activities"),
          isStrong: quote?.isStrong
        ) {
          quote.map { AnyView(QuoteText(text: $0.quote, citation: $0.citation)) }
        }

        slot(
          .reasoning,
          label: Text(
            "Reasoning", tableName: "Activities",
            comment: "The part of an argument that explains the quote"),
          hint: openPart == .reasoning
            ? Text("Pick or drag how the quote proves the claim", tableName: "Activities")
            : Text(
              "Next: explain how the quote proves the claim", tableName: "Activities",
              comment: "An argument's empty reasoning part, waiting for the evidence first"),
          isStrong: reasoning?.isStrong
        ) {
          reasoning.map { AnyView(LessonRichText($0.text)) }
        }
      }

      switch openPart {
      case .evidence where !isChecked:
        candidates(
          title: Text(
            "Quotes", tableName: "Activities", comment: "Above the quotes to pick as evidence"),
          items: SeededShuffle.shuffled(fields.evidence, seed: "evidence \(fields.claim)").map {
            ($0.id, AnyView(QuoteText(text: $0.quote, citation: $0.citation)), $0.quote)
          }, part: .evidence)
      case .reasoning where !isChecked:
        candidates(
          title: Text(
            "Reasoning", tableName: "Activities", comment: "Above the reasoning lines to pick"),
          items: SeededShuffle.shuffled(fields.reasoning, seed: "reasoning \(fields.claim)").map {
            ($0.id, AnyView(LessonRichText($0.text)), $0.text)
          }, part: .reasoning)
      case nil:
        // Checked, the line keeps its room; why each pick is strong or weak is in Explain.
        ActivityCaption(
          Text(
            "Your argument is ready. Check it, or take a part out to change it.",
            tableName: "Activities", comment: "Both parts of an argument are picked")
        )
        .opacity(isChecked ? 0 : 1)
        .accessibilityHidden(isChecked)
      default:
        EmptyView()
      }
    }
  }

  private func slot(
    _ part: Part, label: Text, hint: Text, isStrong: Bool?,
    content: () -> AnyView?
  ) -> some View {
    let filled = content()
    let isOpen = !isChecked && openPart == part
    let verdict: ActivityTileMark = isChecked ? (isStrong == true ? .right : .wrong) : .plain

    return VStack(alignment: .leading, spacing: 6) {
      HStack {
        label
          .typeStyle(.meta.weight(.semibold))
          .foregroundStyle(isOpen || filled != nil ? Color(.foreground) : .mutedForeground)

        Spacer()

        // The verdict takes the take-out button's place, in the same room, so the slot holds still.
        ZStack(alignment: .trailing) {
          if filled != nil {
            Button {
              take(part)
            } label: {
              Label {
                if part == .evidence {
                  Text(
                    "Take the quote out", tableName: "Activities",
                    comment: "Empties an argument's evidence part")
                } else {
                  Text(
                    "Take the reasoning out", tableName: "Activities",
                    comment: "Empties an argument's reasoning part")
                }
              } icon: {
                Image(systemName: "xmark.circle.fill")
              }
              .labelStyle(.iconOnly)
            }
            .buttonStyle(.borderless)
            .foregroundStyle(.mutedForeground)
            .opacity(isChecked ? 0 : 1)
            .disabled(isChecked)
            .accessibilityHidden(isChecked)
          }

          if isChecked {
            Label {
              if isStrong == true {
                Text(
                  "Strong", tableName: "Activities",
                  comment: "After the check: a strong pick in an argument")
              } else {
                Text(
                  "Weak", tableName: "Activities",
                  comment: "After the check: a weak pick in an argument")
              }
            } icon: {
              Image(systemName: verdict.symbol ?? "")
            }
            .typeStyle(.meta.weight(.semibold))
            .foregroundStyle(isStrong == true ? Color.successText : Color.destructiveText)
          }
        }
      }

      if let filled {
        filled
      } else {
        hint
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(12)
    .background(
      slotFill(verdict: verdict, isFilled: filled != nil), in: .rect(cornerRadius: Radius.option)
    )
    .overlay {
      RoundedRectangle(cornerRadius: Radius.option)
        .strokeBorder(
          slotStroke(verdict: verdict, isOpen: isOpen, isTargeted: targetedPart == part),
          style: StrokeStyle(lineWidth: 2, dash: filled == nil ? [5, 4] : []))
    }
    .accessibilityElement(children: .contain)
    .dropDestination(for: ActivityDragItem.self) { dropped, _ in
      guard isOpen, let id = dropped.first?.id else {
        return false
      }

      return pick(id, for: part)
    } isTargeted: { isTargeted in
      targetedPart = isTargeted ? part : (targetedPart == part ? nil : targetedPart)
    }
  }

  private func slotFill(verdict: ActivityTileMark, isFilled: Bool) -> Color {
    switch verdict {
    case .right: Color.success.opacity(0.1)
    case .wrong: Color.destructive.opacity(0.1)
    default: isFilled ? .boxBackground : .clear
    }
  }

  private func slotStroke(verdict: ActivityTileMark, isOpen: Bool, isTargeted: Bool) -> Color {
    switch verdict {
    case .right: .success
    case .wrong: .destructive
    default: isTargeted ? .primary : isOpen ? .primary.opacity(0.5) : Color.border
    }
  }

  private func candidates(title: Text, items: [(String, AnyView, String)], part: Part) -> some View
  {
    VStack(alignment: .leading, spacing: 8) {
      title
        .typeStyle(.body.weight(.medium))

      ForEach(items, id: \.0) { id, content, text in
        Button {
          _ = pick(id, for: part)
        } label: {
          content
        }
        .buttonStyle(ActivityTileStyle(mark: .plain))
        .draggable(ActivityDragItem(id: id))
        .accessibilityLabel(
          part == .evidence
            ? Text(
              "Use as evidence: \(LessonRichText.spoken(text))", tableName: "Activities",
              comment: "VoiceOver: puts a quote in an argument's evidence part")
            : Text(
              "Use as reasoning: \(LessonRichText.spoken(text))", tableName: "Activities",
              comment: "VoiceOver: puts a line in an argument's reasoning part"))
      }
    }
  }

  private func pick(_ id: String, for part: Part) -> Bool {
    guard !isChecked else {
      return false
    }

    switch part {
    case .evidence:
      guard fields.evidence.contains(where: { $0.id == id }) else { return false }
      evidenceId = id
    case .reasoning:
      guard fields.reasoning.contains(where: { $0.id == id }) else { return false }
      reasoningId = id
    }

    report()
    return true
  }

  private func take(_ part: Part) {
    switch part {
    case .evidence: evidenceId = nil
    case .reasoning: reasoningId = nil
    }

    report()
  }

  private func report() {
    if let evidenceId, let reasoningId {
      context.setAnswer(.selection([evidenceId, reasoningId]))
    } else {
      context.setAnswer(nil)
    }
  }
}

private struct QuoteText: View {
  let text: String
  let citation: String

  @Environment(\.legibilityWeight) private var legibilityWeight

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text(LessonRichText.typeset("“\(text)”"), legibility: legibilityWeight)
      Text(citation)
        .typeStyle(.meta)
        .foregroundStyle(.mutedForeground)
    }
  }
}

/// Main's `ArgumentBuilderExplain`: why each pick is strong or weak, with the stronger one where a
/// pick was weak.
private struct ArgumentBuilderExplain: View {
  let fields: ArgumentFields
  let ids: [String]

  @ScaledMetric(relativeTo: .subheadline) private var markWidth = 16.0

  var body: some View {
    let quote = fields.evidence.first { ids.contains($0.id) }
    let reasoning = fields.reasoning.first { ids.contains($0.id) }

    ActivityExplainLines {
      if let quote {
        picked(isStrong: quote.isStrong, why: quote.why) {
          QuoteText(text: quote.quote, citation: quote.citation)
        }
      }

      if quote?.isStrong != true, let strong = fields.evidence.first(where: \.isStrong) {
        stronger(
          Text(
            "Stronger evidence", tableName: "Activities",
            comment: "In Explain: the strong quote, after a weak one was picked"),
          why: strong.why
        ) {
          QuoteText(text: strong.quote, citation: strong.citation)
        }
      }

      if let reasoning {
        picked(isStrong: reasoning.isStrong, why: reasoning.why) {
          LessonRichText(reasoning.text)
        }
      }

      if reasoning?.isStrong != true, let strong = fields.reasoning.first(where: \.isStrong) {
        stronger(
          Text(
            "Stronger reasoning", tableName: "Activities",
            comment: "In Explain: the strong reasoning, after a weak one was picked"),
          why: strong.why
        ) {
          LessonRichText(strong.text)
        }
      }
    }
  }

  private func picked(isStrong: Bool, why: String, @ViewBuilder content: () -> some View)
    -> some View
  {
    ActivityExplainLine {
      ActivityExplainMark(isRight: isStrong)
        .frame(width: markWidth)
    } title: {
      content()
    } note: {
      LessonRichText(why)
    }
  }

  private func stronger(_ label: Text, why: String, @ViewBuilder content: () -> some View)
    -> some View
  {
    ActivityExplainLine {
      Color.clear
        .frame(width: markWidth, height: 1)
    } title: {
      VStack(alignment: .leading, spacing: 2) {
        label
          .typeStyle(.meta.weight(.semibold))
          .foregroundStyle(Color.successText)
        content()
      }
    } note: {
      LessonRichText(why)
    }
  }
}
