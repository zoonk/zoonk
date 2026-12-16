import SwiftUI

/// A row's mark as a symbol in the row's ink. A symbol wider than the rows' mark column (a
/// graduation cap, a game controller) shrinks to it, so every title in the list starts on one edge.
struct RowSymbol: View {
  let name: String

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility
  @ScaledMetric(relativeTo: .body) private var column = MarkColumnMetrics.width
  @Environment(\.displayScale) private var displayScale

  init(_ name: String) {
    self.name = name
  }

  var body: some View {
    let capHeight = TypeStyle.rowTitle.uiFont(dynamicTypeSize, legibility: legibility).capHeight

    symbol
      .alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + capHeight / 2 }
      .offset(y: -1 / displayScale)
      .accessibilityHidden(true)
  }

  @ViewBuilder private var symbol: some View {
    let size = symbolSize

    if size.width > column {
      Image(systemName: name)
        .resizable()
        .scaledToFit()
        .frame(width: column, height: size.height * column / size.width)
    } else {
      Image(systemName: name)
        .typeStyle(.rowTitle)
        .imageScale(.medium)
    }
  }

  private var symbolSize: CGSize {
    let font = TypeStyle.rowTitle.uiFont(dynamicTypeSize, legibility: legibility)
    let configuration = UIImage.SymbolConfiguration(font: font, scale: .medium)
    return UIImage(systemName: name, withConfiguration: configuration)?.size ?? .zero
  }
}
