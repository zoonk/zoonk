import SwiftUI

/// The exam's rule that zeroed an answer, in the notice's words, and the passage that broke it.
private struct WritingZeroRule: View {
  let reason: String
  let quote: String?

  var body: some View {
    Text(reason)
      .typeStyle(.reading)

    if let quote {
      QuotedPassage(quote, style: .reading)
        .foregroundStyle(.mutedForeground)
    }
  }
}

private struct WritingScoreHeading: View {
  let readout: PointsReadout
  let firstDraft: WritingResult?

  var body: some View {
    if let firstDraft, firstDraft.points != nil || firstDraft.zeroReason != nil {
      FlowLayout(spacing: 32, alignment: .bottom, rowSpacing: 24) {
        VStack(alignment: .leading, spacing: 12) {
          Chip(Text("First draft", tableName: "Essay"))
          PointsReadout(
            range: firstDraft.points?.total ?? WritingRange(high: 0, low: 0),
            max: firstDraft.points?.max, decimals: firstDraft.points?.decimals)
        }
        .accessibilityElement(children: .combine)
        VStack(alignment: .leading, spacing: 12) {
          Chip(Text("After feedback", tableName: "Essay"))
          readout
        }
        .accessibilityElement(children: .combine)
        .resultStepTitle()
      }
    } else {
      VStack(alignment: .leading, spacing: 2) {
        readout
        Text("Estimated score", tableName: "Essay")
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
      .accessibilityElement(children: .combine)
      .resultStepTitle()
    }
  }
}

/// The score a result leads with: points, or the zero an answer graded in levels got by a rule.
/// Levels with no zero have no number, so there's nothing to draw.
struct WritingReadoutSection: View {
  let grade: WritingResult
  let prompt: WritingPrompt
  var firstDraft: WritingResult?

  var body: some View {
    if let points = grade.points {
      WritingPointsSection(points: points, grade: grade, prompt: prompt, firstDraft: firstDraft)
    } else if let zeroReason = grade.zeroReason {
      WritingZeroSection(reason: zeroReason, quote: grade.zeroQuote, firstDraft: firstDraft)
    }
  }
}

extension WritingResult {
  /// A score to show: points, or the zero an answer graded in levels got by a rule.
  var hasScore: Bool { points != nil || zeroReason != nil }
}

/// An answer graded in levels that breaks one of the exam's zero rules: the zero, then the rule in
/// the notice's words. With no scale, the zero stands alone (main's `ZeroHeader`).
private struct WritingZeroSection: View {
  let reason: String
  let quote: String?
  let firstDraft: WritingResult?

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 12) {
        WritingScoreHeading(
          readout: PointsReadout(range: WritingRange(high: 0, low: 0)), firstDraft: firstDraft
        )
        .layoutBlock(.readout)
        WritingZeroRule(reason: reason, quote: quote)
      }
      .padding(.vertical, 4)
    }
  }
}

/// The total as a range on the question's scale, its meter with the minimum's tick, and a zero's
/// rule (main's `PointsHeader`).
private struct WritingPointsSection: View {
  let points: WritingResult.Points
  let grade: WritingResult
  let prompt: WritingPrompt
  let firstDraft: WritingResult?

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 12) {
        WritingScoreHeading(
          readout: PointsReadout(range: points.total, max: points.max, decimals: points.decimals),
          firstDraft: firstDraft
        )
        .layoutBlock(.readout)

        VStack(alignment: .leading, spacing: 6) {
          let part = prompt.partMinimum
          let sameScale = part?.max == points.max
          RangeBar(
            range: points.total, max: points.max,
            minimum: sameScale ? part?.share.map { $0 * points.max } : nil)

          if let part {
            let label = Text(
              verbatim: [prompt.part, minimumText(part.minimum, max: part.max)].compactMap(\.self)
                .joinedFacts())
            if sameScale {
              MinimumLegend(label)
            } else {
              label.typeStyle(.note).foregroundStyle(.mutedForeground)
            }
          }
        }

        if let zeroReason = grade.zeroReason {
          WritingZeroRule(reason: zeroReason, quote: grade.zeroQuote)
        }
      }
      .padding(.vertical, 4)
    }
  }
}

/// A range of points on its scale: what's surely earned, then what may be, then the rest. With
/// nothing measured there is nothing to draw, so the words beside it say so.
struct RangeBar: View {
  let range: WritingRange?
  let max: Double
  var minimum: Double?
  var tint = Color.success
  var uncertainOpacity = 0.4

  var body: some View {
    if let range {
      let low = Swift.max(0, Swift.min(1, range.low / max))
      let high = Swift.max(low, Swift.min(1, range.high / max))

      MeterParts(
        parts: [
          low > 0 ? .init(weight: low, fill: .color(tint)) : nil,
          high > low
            ? .init(weight: high - low, fill: .color(tint.opacity(uncertainOpacity))) : nil,
          high < 1 ? .init(weight: 1 - high, fill: .track) : nil,
        ].compactMap { $0 }
      )
      .overlay {
        if let minimum { MeterTick(share: minimum / max) }
      }
      .accessibilityHidden(true)
    }
  }
}

/// A passage of the learner's text, set off by a bar in its color.
struct QuotedPassage: View {
  let text: String
  let accent: Color
  let isItalic: Bool
  let style: TypeStyle

  init(
    _ text: String, accent: Color = .border, isItalic: Bool = true, style: TypeStyle = .body
  ) {
    self.text = text
    self.accent = accent
    self.isItalic = isItalic
    self.style = style
  }

  var body: some View {
    Text(text)
      .italic(isItalic)
      .typeStyle(style)
      .padding(.leading, 12)
      .overlay(alignment: .leading) {
        Rectangle().fill(accent).frame(width: 2)
      }
  }
}

/// The tick's legend under a meter, marked as the tick is.
struct MinimumLegend: View {
  let text: Text

  init(_ text: Text) {
    self.text = text
  }

  @ScaledMetric(relativeTo: .footnote) private var tick = 14.0

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 8) {
      Capsule()
        .fill(Color(.foreground))
        .frame(width: 2, height: tick)
        .alignmentGuide(.firstTextBaseline) { $0[.bottom] - 3 }
        .accessibilityHidden(true)
      text
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
    }
  }
}
