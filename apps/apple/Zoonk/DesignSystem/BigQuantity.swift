import SwiftUI

/// Main's `BigQuantity` (Android's `Readout`): a quantity the eye lands on, its numbers in the readout role with tabular
/// figures and its words ("min left", "/ 5 hr") smaller and medium in the secondary color.
struct BigQuantity: View {
  let text: String
  let style: TypeStyle
  let color: Color

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight

  init(_ text: String, style: TypeStyle = .momentReadout, color: Color = Color(.foreground)) {
    self.text = text
    self.style = style
    self.color = color
  }

  var body: some View {
    Self.text(
      text,
      unitFont: Self.unitFont(
        dynamicTypeSize: dynamicTypeSize, legibilityWeight: legibilityWeight,
        beside: style)
    )
    .typeStyle(style)
    .foregroundStyle(color)
  }

  /// The quantity as one `Text` for a view that sets the readout role and its color itself, such as
  /// a stat tile: its numbers take the role, its words `unitFont` in the secondary color.
  nonisolated static func text(_ text: String, unitFont: Font) -> Text {
    parts(text).reduce(Text(verbatim: "")) { line, part in
      part.isNumber
        ? Text("\(line)\(Text(verbatim: part.text))")
        : Text(
          "\(line)\(Text(verbatim: part.text).font(unitFont).tracking(0).foregroundStyle(.mutedForeground))"
        )
    }
  }

  /// Main's `max(0.45em, 0.8125rem)` medium words beside the readout, Bold Text included.
  static func unitFont(
    dynamicTypeSize: DynamicTypeSize, legibilityWeight: LegibilityWeight?,
    beside readout: TypeStyle = .readout
  ) -> Font {
    var environment = EnvironmentValues()
    environment.dynamicTypeSize = dynamicTypeSize
    environment.legibilityWeight = legibilityWeight
    let words = TypeStyle(
      size: (readout.size * 0.45).rounded(), relativeTo: readout.relativeTo, weight: .medium)
    return (words.size > TypeStyle.smallButton.size ? words : .smallButton).font(in: environment)
  }

  /// Main's `splitQuantity`: a number keeps its sign, its separators and a percent sign, or a
  /// plus after it ("10+"). A space between thousands is a separator ("3 000" in French). A
  /// range's en dash joins its ends ("450–570", "24%–41%").
  nonisolated static func parts(_ text: String) -> [(text: String, isNumber: Bool)] {
    var parts: [(text: String, isNumber: Bool)] = []
    var rest = Substring(text)

    while let match = rest.firstMatch(
      of:
        #/
        [~≈+\-−]?\d(?:[\d.,:]|[\u{00A0}\u{202F}](?=\d{3}(?!\d)))*
        (?:(?:[\u{00A0}\u{202F}]?%)?–\d[\d.,:]*)?
        (?:[\u{00A0}\u{202F}]?%|\+)?
        /#
    ) {
      if match.range.lowerBound > rest.startIndex {
        parts.append((String(rest[..<match.range.lowerBound]), false))
      }

      parts.append((String(match.output), true))
      rest = rest[match.range.upperBound...]
    }

    if !rest.isEmpty {
      parts.append((String(rest), false))
    }

    return parts
  }
}

/// A readout whose one `lead` is large and the rest of the line small, as main's readouts set
/// "Same every day" or "4 of 11 answered", where a second number is part of the words.
struct LeadReadout: View {
  let text: String
  let lead: String
  var style = TypeStyle.momentReadout

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight

  var body: some View {
    let unitFont = BigQuantity.unitFont(
      dynamicTypeSize: dynamicTypeSize, legibilityWeight: legibilityWeight, beside: style)

    Group {
      if let range = text.range(of: lead) {
        Text(
          "\(Text(verbatim: String(text[..<range.lowerBound])).font(unitFont).tracking(0).foregroundStyle(.mutedForeground))\(Text(verbatim: lead))\(Text(verbatim: String(text[range.upperBound...])).font(unitFont).tracking(0).foregroundStyle(.mutedForeground))"
        )
      } else {
        BigQuantity.text(text, unitFont: unitFont)
      }
    }
    .typeStyle(style)
    .foregroundStyle(Color(.foreground))
  }
}

/// A readout with a second fact at its line's end, both on one baseline, as main's
/// `flex-wrap items-baseline justify-between`: the fact goes under the readout when both don't fit.
struct ReadoutRow<Readout: View, End: View>: View {
  @ViewBuilder let readout: Readout
  @ViewBuilder let end: End

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(alignment: .lastTextBaseline, spacing: 0) {
        readout
        Spacer(minLength: 16)
        end
      }

      VStack(alignment: .leading, spacing: 4) {
        readout
        end
      }
    }
  }
}
