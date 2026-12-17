import SwiftUI

/// One mock among a few to pick, as main's `MockTile`.
struct MockTile: Identifiable {
  let id: String
  let name: String
  /// Which day's test it is, on an exam sat over several.
  var day: String?
  /// How the learner last did on it, 0 to 100; absent before they sat it.
  var lastPercent: Int?
  /// When a written test's gradings come back, once today's ran out.
  var returns: String?
  /// False for a written test, whose grade is no share of right answers.
  var isScored: Bool
}

/// Main's `MockTiles`: one pick among a few mocks, each a tile with how the learner last did on it.
/// `spansLast` gives a lone last tile its whole row where the tiles sit two abreast, as the one
/// mock that is all the others.
struct MockTiles: View {
  let tiles: [MockTile]
  let picked: String?
  var spansLast = false
  let pick: (String) -> Void

  @Environment(\.stacksContent) private var isStacked

  var body: some View {
    TileGrid(isStacked: isStacked, spansLast: spansLast) {
      ForEach(tiles) { tile in
        let isPicked = tile.id == picked

        Button {
          pick(tile.id)
        } label: {
          MockTileLabel(tile: tile)
        }
        .buttonStyle(MockTileStyle(isPicked: isPicked))
        .choiceTraits(.one, isPicked: isPicked)
        .layoutCellControl("tile")
      }
    }
  }
}

private struct MockTileLabel: View {
  let tile: MockTile

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      VStack(alignment: .leading, spacing: 2) {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
          Text(verbatim: tile.name)
            .typeStyle(.rowTitle)
            .foregroundStyle(Color(.foreground))
            .frame(maxWidth: .infinity, alignment: .leading)

          if let percent = tile.lastPercent.map({ MockLabels.percent(Double($0)) }) {
            Text(verbatim: percent)
              .typeStyle(.data)
              .foregroundStyle(.mutedForeground)
              .fixedSize()
              .accessibilityLabel(
                Text(verbatim: "\(String(localized: "Last result", table: "Voice")) \(percent)"))
          }
        }

        if let day = tile.day {
          Text(verbatim: day)
            .typeStyle(.meta)
            .foregroundStyle(.mutedForeground)
        }

        if let returns = tile.returns {
          FactSegments(facts: [.init(text: returns, symbol: "clock")])
            .typeStyle(.meta)
            .foregroundStyle(.mutedForeground)
        }
      }

      Spacer(minLength: 12)

      if tile.isScored {
        Meter(value: Double(tile.lastPercent ?? 0) / 100)
          .accessibilityHidden(true)
      }
    }
    .multilineTextAlignment(.leading)
    .padding(12)
    .frame(maxWidth: .infinity, minHeight: 80, maxHeight: .infinity, alignment: .topLeading)
  }
}

/// Main's tile: a quiet fill and no line; the pick on its tint inside an ink ring.
private struct MockTileStyle: ButtonStyle {
  let isPicked: Bool

  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  func makeBody(configuration: Configuration) -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)

    configuration.label
      .background(fill(isPressed: configuration.isPressed), in: shape)
      .overlay {
        if isPicked {
          shape.strokeBorder(Color(.foreground), lineWidth: 2)
        }
      }
      .contentShape(shape)
      .scaleEffect(configuration.isPressed && !reduceMotion ? 0.99 : 1)
      .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
  }

  private func fill(isPressed: Bool) -> Color {
    if isPicked {
      return .selectedTint
    }

    return isPressed ? .muted : Color.muted.opacity(0.6)
  }
}

/// Main's tile grid: two to a row, three from 672pt and four from 896pt, as main's container
/// queries, 8pt apart, each row as tall as its tallest tile. One to a row where text stacks, so names
/// keep whole words.
private struct TileGrid: Layout {
  var isStacked: Bool
  var spansLast: Bool

  private let spacing: CGFloat = 8

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = proposal.replacingUnspecifiedDimensions().width
    let heights = rows(subviews, width: width).map(\.height)

    return CGSize(
      width: width,
      height: heights.reduce(0, +) + spacing * CGFloat(max(heights.count - 1, 0)))
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    var y = bounds.minY

    for row in rows(subviews, width: bounds.width) {
      var x = bounds.minX

      for index in row.tiles {
        subviews[index].place(
          at: CGPoint(x: x, y: y), anchor: .topLeading,
          proposal: ProposedViewSize(width: row.tileWidth, height: row.height))
        x += row.tileWidth + spacing
      }

      y += row.height + spacing
    }
  }

  private func columns(for width: CGFloat) -> Int {
    if isStacked { return 1 }
    if width >= 896 { return 4 }
    return width >= 672 ? 3 : 2
  }

  private func rows(_ subviews: Subviews, width: CGFloat)
    -> [(tiles: Range<Int>, tileWidth: CGFloat, height: CGFloat)]
  {
    let columns = columns(for: width)
    let columnWidth = max(0, (width - spacing * CGFloat(columns - 1)) / CGFloat(columns))

    return stride(from: 0, to: subviews.count, by: columns).map { start in
      let tiles = start..<min(start + columns, subviews.count)
      let spans = spansLast && columns == 2 && tiles.count == 1
      let tileWidth = spans ? width : columnWidth
      let height =
        tiles.map { subviews[$0].sizeThatFits(ProposedViewSize(width: tileWidth, height: nil)) }
        .map(\.height).max() ?? 0

      return (tiles, tileWidth, height)
    }
  }
}
