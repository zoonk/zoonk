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

/// Photos of a board, three across, or four where there's room. Lazy although they're few: in a list's
/// row, a menu among plain stacks or in a `Layout` is drawn and never hears a tap.
struct BoardTiles<Tiles: View>: View {
  @State private var across = 3
  @ViewBuilder let tiles: Tiles

  var body: some View {
    LazyVGrid(
      columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: across), spacing: 10
    ) {
      tiles
    }
    // A sheet is as tall as its list, which leaves a lazy grid short.
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: 576)
    .frame(maxWidth: .infinity, alignment: .leading)
    .onGeometryChange(for: Int.self) {
      $0.size.width >= 480 ? 4 : 3
    } action: {
      across = $0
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
          .overlay { Circle().strokeBorder(Color(.input)) }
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
