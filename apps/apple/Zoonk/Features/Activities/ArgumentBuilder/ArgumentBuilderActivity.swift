import SwiftUI

extension ActivityRenderer {
  static let argumentBuilder = ActivityRenderer(
    template: "argumentBuilder",
    expected: { .selection($0.strongIds) },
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
          Text("Claim", tableName: "Activities")
            .typeStyle(.meta.weight(.semibold))
            .foregroundStyle(.vizAccent)
          LessonRichText(fields.claim)
            .typeWeight(.medium)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(Color.vizAccentSoft, in: .rect(cornerRadius: Radius.xl))
        .accessibilityElement(children: .combine)

        slot(
          .evidence,
          label: Text(
            "Evidence", tableName: "Activities"),
          hint: Text(
            "Pick or drag the quote that best supports the claim", tableName: "Activities"),
          isStrong: quote?.isStrong
        ) {
          quote.map { AnyView(QuoteText(text: $0.quote, citation: $0.citation)) }
        }

        slot(
          .reasoning,
          label: Text(
            "Reasoning", tableName: "Activities"),
          hint: openPart == .reasoning
            ? Text("Pick or drag how the quote proves the claim", tableName: "Activities")
            : Text(
              "Next: explain how the quote proves the claim", tableName: "Activities"),
          isStrong: reasoning?.isStrong
        ) {
          reasoning.map { AnyView(LessonRichText($0.text)) }
        }
      }

      switch openPart {
      case .evidence where !context.phase.isChecked:
        candidates(
          title: Text(
            "Quotes", tableName: "Activities"),
          items: SeededShuffle.shuffled(fields.evidence, seed: "evidence \(fields.claim)").map {
            (
              $0.id, AnyView(QuoteText(text: $0.quote, citation: $0.citation)),
              Text(
                "Use as evidence: \(LessonRichText.spoken($0.quote)), \($0.citation)",
                tableName: "Activities")
            )
          }, part: .evidence)
      case .reasoning where !context.phase.isChecked:
        candidates(
          title: Text(
            "Reasoning", tableName: "Activities"),
          items: SeededShuffle.shuffled(fields.reasoning, seed: "reasoning \(fields.claim)").map {
            (
              $0.id, AnyView(LessonRichText($0.text)),
              Text("Use as reasoning: \(LessonRichText.spoken($0.text))", tableName: "Activities")
            )
          }, part: .reasoning)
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
    let isOpen = !context.phase.isChecked && openPart == part
    let verdict: ActivityTileMark =
      context.phase.isChecked ? (isStrong == true ? .right : .wrong) : .plain

    let verdictColor = isStrong == true ? Color.successText : Color.destructiveText
    let labelColor = isOpen || filled != nil ? Color.vizAccent : .mutedForeground

    let title =
      label
      .typeStyle(.meta.weight(.semibold))
      .foregroundStyle(context.phase.isChecked ? verdictColor : labelColor)

    // The verdict takes the take-out button's place, in room both verdicts hold from the start, so
    // the slot holds still. Where the label and that room can't share a line, the room goes under
    // the label, before and after the check alike.
    let end = ZStack(alignment: .trailing) {
      verdictLabel(isStrong: true).hidden()
      verdictLabel(isStrong: false).hidden()

      if filled != nil {
        Button {
          take(part)
        } label: {
          Label {
            if part == .evidence {
              Text(
                "Take the quote out", tableName: "Activities")
            } else {
              Text(
                "Take the reasoning out", tableName: "Activities")
            }
          } icon: {
            Image(systemName: "xmark.circle.fill")
          }
          .labelStyle(.iconOnly)
        }
        .buttonStyle(.borderless)
        .foregroundStyle(.mutedForeground)
        .opacity(context.phase.isChecked ? 0 : 1)
        .disabled(context.phase.isChecked)
        .accessibilityHidden(context.phase.isChecked)
      }

      if context.phase.isChecked {
        verdictLabel(isStrong: isStrong == true)
          .foregroundStyle(verdictColor)
      }
    }

    return VStack(alignment: .leading, spacing: 6) {
      ViewThatFits(in: .horizontal) {
        HStack {
          title
          Spacer()
          end
        }

        VStack(alignment: .trailing, spacing: 2) {
          title
            .frame(maxWidth: .infinity, alignment: .leading)
          end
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
      slotFill(
        verdict: verdict, isFilled: filled != nil, isOpen: isOpen, isTargeted: targetedPart == part),
      in: .rect(cornerRadius: Radius.xl)
    )
    .overlay {
      RoundedRectangle(cornerRadius: Radius.xl)
        .strokeBorder(
          slotStroke(verdict: verdict, isOpen: isOpen, isTargeted: targetedPart == part),
          style: StrokeStyle(lineWidth: 1, dash: filled == nil ? [3, 2] : []))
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

  private func verdictLabel(isStrong: Bool) -> some View {
    Label {
      if isStrong {
        Text(
          "Strong", tableName: "Activities")
      } else {
        Text(
          "Weak", tableName: "Activities")
      }
    } icon: {
      Image(systemName: (isStrong ? ActivityTileMark.right : .wrong).symbol ?? "")
    }
    .typeStyle(.meta.weight(.semibold))
  }

  private func slotFill(verdict: ActivityTileMark, isFilled: Bool, isOpen: Bool, isTargeted: Bool)
    -> Color
  {
    switch verdict {
    case .right: Color.success.opacity(0.1)
    case .wrong: Color.destructive.opacity(0.1)
    default:
      if isFilled {
        .boxBackground
      } else if isOpen {
        Color.vizAccentSoft.opacity(isTargeted ? 1 : 0.4)
      } else {
        .clear
      }
    }
  }

  private func slotStroke(verdict: ActivityTileMark, isOpen: Bool, isTargeted: Bool) -> Color {
    switch verdict {
    case .right: .success
    case .wrong: .destructive
    default: isOpen ? Color.vizAccent.opacity(isTargeted ? 1 : 0.6) : Color.border
    }
  }

  private func candidates(title: Text, items: [(String, AnyView, Text)], part: Part) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      title
        .typeStyle(.meta.weight(.medium))
        .foregroundStyle(.mutedForeground)

      ForEach(items, id: \.0) { id, content, label in
        Button {
          _ = pick(id, for: part)
        } label: {
          HStack(alignment: .top, spacing: 10) {
            Image(systemName: "line.3.horizontal")
              .typeStyle(.body)
              .foregroundStyle(.mutedForeground)
              .accessibilityHidden(true)
            content
          }
        }
        .buttonStyle(ActivityTileStyle(mark: .plain))
        .background(Color(.background), in: .rect(cornerRadius: Radius.xl))
        .draggable(ActivityDragItem(id: id))
        .accessibilityLabel(label)
      }
    }
  }

  private func pick(_ id: String, for part: Part) -> Bool {
    guard !context.phase.isChecked else {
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

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      LessonRichText("“\(text)”")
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
            "Stronger evidence", tableName: "Activities"),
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
            "Stronger reasoning", tableName: "Activities"),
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
