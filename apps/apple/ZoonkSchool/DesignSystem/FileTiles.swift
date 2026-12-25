import SwiftUI

/// How a tile is cut: a page of paper, or a board, which is wider than it's tall.
enum TileShape {
  case board, page

  fileprivate var ratio: CGFloat {
    switch self {
    case .board: 4 / 3
    case .page: 3 / 4
    }
  }
}

struct WorkTile<Content: View>: View {
  var shape = TileShape.page
  var fill = Color.muted
  @ViewBuilder let content: Content

  var body: some View {
    Color.clear
      .aspectRatio(shape.ratio, contentMode: .fit)
      .overlay { content }
      .background(fill)
      .clipShape(.rect(cornerRadius: Radius.xl))
      .contentShape(.rect(cornerRadius: Radius.xl))
  }
}

struct AddTile: View {
  let symbol: String
  let words: Text
  var shape = TileShape.page

  var body: some View {
    WorkTile(shape: shape, fill: .clear) {
      Image(systemName: symbol)
        .typeStyle(.section)
        .foregroundStyle(.mutedForeground)
    }
    .overlay {
      RoundedRectangle(cornerRadius: Radius.xl)
        .strokeBorder(
          Color.mutedForeground.opacity(0.6), style: StrokeStyle(lineWidth: 1, dash: [4]))
    }
    .accessibilityElement()
    .accessibilityLabel(words)
    .accessibilityAddTraits(.isButton)
  }
}

/// Photos of a board, three across, or four where there's room. A sheet is as tall as they are from its
/// first frame, which a lazy grid isn't.
struct BoardTiles: Layout {
  private static let gap = 10.0
  private static let widest = 576.0
  private static let fourAcross = 480.0

  private func tile(_ width: Double) -> (across: Int, size: CGSize) {
    let across = width >= Self.fourAcross ? 4 : 3
    let side = (min(width, Self.widest) - Self.gap * Double(across - 1)) / Double(across)
    return (across, CGSize(width: side, height: side / TileShape.board.ratio))
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = proposal.replacingUnspecifiedDimensions().width
    let (across, size) = tile(width)
    let rows = Double((subviews.count + across - 1) / across)
    return CGSize(width: width, height: max(0, rows * (size.height + Self.gap) - Self.gap))
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    let (across, size) = tile(bounds.width)

    for (index, subview) in subviews.enumerated() {
      subview.place(
        at: CGPoint(
          x: bounds.minX + Double(index % across) * (size.width + Self.gap),
          y: bounds.minY + Double(index / across) * (size.height + Self.gap)),
        proposal: ProposedViewSize(size))
    }
  }
}

extension HandedInFile.Kind {
  /// "Photo 1" or "File 2": what something sent is called, by its place among the rest.
  func label(_ number: Int) -> String {
    switch self {
    case .file:
      String(
        localized: "File \(number)", table: "Study",
        comment: "For VoiceOver: something handed in, by its number.")
    case .photo:
      String(
        localized: "Photo \(number)", table: "Study",
        comment: "For VoiceOver: something handed in, by its number.")
    case .voice:
      String(
        localized: "Recording \(number)", table: "Study",
        comment: "For VoiceOver: something handed in, by its number.")
    }
  }
}

extension View {
  /// The way to take a tile out. Nil leaves it in.
  func removable(_ name: String, by remove: (() -> Void)?) -> some View {
    overlay(alignment: .topTrailing) {
      if let remove {
        Button(action: remove) {
          Label {
            Text("Remove \(name)", tableName: "Study")
          } icon: {
            Image(systemName: "xmark")
          }
          .labelStyle(.iconOnly)
          .typeStyle(.note.weight(.medium))
          .foregroundStyle(Color(.foreground))
          .frame(width: 32, height: 32)
          .background(Color(.background), in: .circle)
          .frame(width: 44, height: 44)
          .contentShape(.rect)
        }
        .buttonStyle(.plain)
      }
    }
  }
}

/// A photo the school keeps, opening at full size.
struct PhotoTile: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var image: UIImage?
  @State private var hasFailed = false
  @State private var isWhole = false

  let path: String
  let label: String
  var shape = TileShape.page

  var body: some View {
    Button {
      if image != nil { isWhole = true }
    } label: {
      WorkTile(shape: shape) {
        if let image {
          Image(uiImage: image)
            .resizable()
            .scaledToFill()
        } else if hasFailed {
          Image(systemName: "photo")
            .typeStyle(.section)
            .foregroundStyle(.mutedForeground)
        } else {
          ProgressView()
        }
      }
    }
    .buttonStyle(.plain)
    .accessibilityElement()
    .accessibilityLabel(Text(verbatim: label))
    .accessibilityAddTraits([.isButton, .isImage])
    .task(id: path) {
      image = await dependencies.schoolFiles.image(path)
      hasFailed = image == nil && !Task.isCancelled
    }
    .fullScreenCover(isPresented: $isWhole) {
      if let image { WholePhoto(image: image, label: label) }
    }
  }
}

/// As large as the screen, and closer with two fingers.
private struct WholePhoto: View {
  @Environment(\.dismiss) private var dismiss

  let image: UIImage
  let label: String

  var body: some View {
    NavigationStack {
      ZoomableImage(image: image, imageLabel: Text(verbatim: label))
        .sheetClose { dismiss() }
    }
    .zoonkStyles()
  }
}
