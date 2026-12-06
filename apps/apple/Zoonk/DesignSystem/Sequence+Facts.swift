import SwiftUI

extension Sequence<String> {
  /// Plain text for VoiceOver, editor values and names interpolated into sentences.
  /// Visible metadata uses `FactSegments` so wrapping happens between facts.
  func joinedFacts() -> String {
    map(\.asFact).joined(separator: "\u{00A0}· ")
  }
}

extension String {
  var asFact: String {
    guard let lead = first, lead.isNumber || lead == "~" else { return self }

    return replacing(" ", with: "\u{00A0}")
  }
}

struct FactSegments: View {
  struct Fact {
    let text: String
    var compact: String?
    var color: Color?
    /// Muted after the text, such as an amount's unit.
    var unit: String?
    /// What VoiceOver says instead of the text and its unit.
    var spoken: String?
    /// A face other than the line's, such as a state's words among data set in mono.
    var face: TypeStyle.Face?
    /// A small symbol before the text, such as the bookmark of an answer marked as not sure.
    var symbol: String?
    var symbolColor: Color?
  }

  let facts: [Fact]

  /// Wrapped rows line up as the text around them does, such as on the end of a header's row.
  @Environment(\.multilineTextAlignment) private var textAlignment
  /// Main's `size-3.5` mark: one width for every symbol, so the words after them share an edge.
  @ScaledMetric(relativeTo: .caption) private var symbolWidth = 14.0

  init(_ facts: [String]) { self.facts = facts.map { Fact(text: $0) } }
  init(facts: [Fact]) { self.facts = facts }

  var body: some View {
    FlowLayout(
      spacing: 5, alignment: .firstTextBaseline, rowAlignment: rowAlignment, rowSpacing: 4
    ) {
      ForEach(Array(facts.enumerated()), id: \.offset) { index, fact in
        if index > 0 {
          Text(verbatim: "·")
            .fixedSize()
            .frame(minWidth: 0, maxWidth: .infinity, minHeight: 0, maxHeight: .infinity)
            .clipped()
            .layoutValue(key: FlowLayout.Separator.self, value: true)
            .accessibilityHidden(true)
        }
        ViewThatFits(in: .horizontal) {
          text(fact.text, fact: fact).fixedSize()
          if let compact = fact.compact {
            text(compact, fact: fact).fixedSize()
          }
          text(fact.compact ?? fact.text, fact: fact)
            .fixedSize(horizontal: false, vertical: true)
        }
        .typeFace(fact.face)
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: facts.map { $0.spoken ?? $0.text }.joinedFacts()))
  }

  private var rowAlignment: HorizontalAlignment {
    switch textAlignment {
    case .leading: .leading
    case .center: .center
    case .trailing: .trailing
    }
  }

  @ViewBuilder private func text(_ words: String, fact: Fact) -> some View {
    let lead = Group {
      if let color = fact.color {
        Text(verbatim: words).foregroundStyle(color)
      } else {
        Text(verbatim: words)
      }
    }

    if fact.symbol != nil || fact.unit != nil {
      HStack(alignment: .firstTextBaseline, spacing: 4) {
        if let symbol = fact.symbol {
          Group {
            if let color = fact.symbolColor ?? fact.color {
              Image(systemName: symbol).foregroundStyle(color)
            } else {
              Image(systemName: symbol)
            }
          }
          .imageScale(.small)
          .frame(minWidth: symbolWidth)
        }
        lead
        if let unit = fact.unit {
          Text(verbatim: unit).foregroundStyle(.mutedForeground)
        }
      }
    } else {
      lead
    }
  }
}
