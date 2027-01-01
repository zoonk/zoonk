import SwiftUI

/// A class's faces: four across on a phone, as many as seven on a wide screen, and fewer when the
/// words are large. A row is as tall as its tallest.
struct FaceGrid: Layout {
  private static let mostAcross = 7

  let faceWidth: Double
  var gap = 6.0

  private func across(_ width: Double) -> Int {
    min(max(Int((width + gap) / (faceWidth + gap)), 2), Self.mostAcross)
  }

  private func rows(_ width: Double, _ subviews: Subviews) -> (cell: Double, heights: [Double]) {
    let count = across(width)
    let cell = (width - gap * Double(count - 1)) / Double(count)
    let heights = subviews.map {
      Double($0.sizeThatFits(ProposedViewSize(width: cell, height: nil)).height)
    }

    return (
      cell,
      stride(from: 0, to: heights.count, by: count).map {
        heights[$0..<min($0 + count, heights.count)].max() ?? 0
      }
    )
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = proposal.replacingUnspecifiedDimensions().width
    let heights = rows(width, subviews).heights
    return CGSize(
      width: width, height: heights.reduce(0, +) + gap * Double(max(0, heights.count - 1)))
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    let count = across(bounds.width)
    let (cell, heights) = rows(bounds.width, subviews)
    var top = bounds.minY

    for (row, height) in heights.enumerated() {
      for index in (row * count)..<min((row + 1) * count, subviews.count) {
        let left = bounds.minX + Double(index % count) * (cell + gap)
        subviews[index].place(
          at: CGPoint(x: left, y: top), proposal: ProposedViewSize(width: cell, height: height))
      }

      top += height + gap
    }
  }
}

/// What a face's tile says around it: what everybody with them must know, one quiet line for a grown-up
/// and their number in the class.
struct TileNotes {
  var alerts: [String] = []
  var line: String?
  var number: Int?
}

/// A health alert, as its mark and words.
struct AlertWords: View {
  let words: String

  var body: some View {
    Text("\(Image(systemName: "exclamationmark.triangle")) \(Text(verbatim: words))")
      .typeStyle(.small.weight(.medium))
      .foregroundStyle(.warningText)
  }
}

/// Their number in the class, in a face's corner.
struct TileNumber: View {
  let number: Int
  var color = Color.mutedForeground

  var body: some View {
    Text(number, format: .number)
      .typeStyle(.small.monospaced())
      .foregroundStyle(color)
      .padding(6)
  }
}

/// One student to tap. `note` says to VoiceOver what `mark` and the warning draw in the corners.
struct FaceTile: View {
  enum Tone {
    case outline, plain, solid
  }

  /// Whose ground is theirs on every page.
  let id: String
  let name: ShownName
  var notes = TileNotes()
  var tone = Tone.plain
  var isOn = false
  var note = ""
  var mark: String?
  let action: () -> Void

  @Environment(\.colorScheme) private var colorScheme

  var body: some View {
    Button(action: action) {
      VStack(spacing: 4) {
        PersonFace(person: FacePerson(id: id, initials: name.initials))
        Text(verbatim: name.short)
          .typeStyle(.meta.weight(.medium))
          .foregroundStyle(foreground)
          .lineLimit(2)
        if let line = notes.line {
          Text(verbatim: line)
            .typeStyle(.small)
            .foregroundStyle(tone == .solid ? foreground : .mutedForeground)
            .lineLimit(2)
        }
        ForEach(notes.alerts, id: \.self) { alert in
          AlertWords(words: alert)
            // A filled tile is as light or dark as the other mode's page.
            .environment(
              \.colorScheme, tone == .solid ? (colorScheme == .dark ? .light : .dark) : colorScheme)
        }
      }
      .multilineTextAlignment(.center)
      .padding(.horizontal, 4)
      .padding(.vertical, 8)
      .frame(maxWidth: .infinity, minHeight: 64, maxHeight: .infinity, alignment: .top)
      .overlay(alignment: .topTrailing) {
        if let mark {
          Image(systemName: mark)
            .typeStyle(.smallButton)
            .foregroundStyle(foreground)
            .padding(6)
        }
      }
      .overlay(alignment: .topLeading) {
        if let number = notes.number {
          TileNumber(number: number, color: tone == .solid ? foreground : .mutedForeground)
        }
      }
    }
    .buttonStyle(FaceTileStyle(tone: tone))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: words))
    .accessibilityAddTraits(isOn ? [.isButton, .isSelected] : .isButton)
    .accessibilityAction(.default, action)
  }

  private var words: String {
    let said = [notes.number?.formatted(), name.full, notes.line, note].compactMap(\.self)
    return (said + notes.alerts).filter { !$0.isEmpty }.joined(separator: ", ")
  }

  private var foreground: Color {
    tone == .solid ? Color(.background) : Color(.foreground)
  }
}

private struct FaceTileStyle: ButtonStyle {
  let tone: FaceTile.Tone

  func makeBody(configuration: Configuration) -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)

    configuration.label
      .background(fill, in: shape)
      .overlay {
        if tone == .outline { shape.strokeBorder(Color(.foreground), lineWidth: 2) }
      }
      .contentShape(shape)
      .opacity(configuration.isPressed ? 0.7 : 1)
  }

  private var fill: Color {
    switch tone {
    case .outline: Color(.background)
    case .plain: Color.muted.opacity(0.6)
    case .solid: Color(.foreground)
    }
  }
}

/// The width a face asks for, which grows with its words.
struct FaceWidth: DynamicProperty {
  @ScaledMetric(relativeTo: .footnote) var value = 74.0
}
