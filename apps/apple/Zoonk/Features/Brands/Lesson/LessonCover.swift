import SwiftUI

/// Main's `LessonCoverPicture`: what helps to find a lesson again beside its title. A thin icon in
/// the title's ink, or the lesson's own photo.
struct LessonCover: View {
  @Environment(\.imageLoader) private var images

  let cover: CompanyCourse.Cover?
  let photoSide: CGFloat
  let iconSide: CGFloat
  /// Anything takes a photo's room among photos, so the titles start on one edge.
  var isAmongPhotos = false

  /// Of the photo's room.
  private static let iconAmongPhotos = 28.0 / 48

  var body: some View {
    Group {
      switch cover {
      case .icon(let line): icon(line)
      case .picture(let picture): photo(picture)
      case nil:
        let side = isAmongPhotos ? photoSide : iconSide
        Color.clear.frame(width: side, height: side)
      }
    }
    .accessibilityHidden(true)
  }

  @ViewBuilder private func icon(_ line: String) -> some View {
    if isAmongPhotos {
      let side = photoSide * Self.iconAmongPhotos

      RoundedRectangle(cornerRadius: Radius.lg, style: .continuous)
        .fill(.muted)
        .frame(width: photoSide, height: photoSide)
        .overlay { ThinIcon(line: line).frame(width: side, height: side) }
    } else {
      ThinIcon(line: line).frame(width: iconSide, height: iconSide)
    }
  }

  private func photo(_ picture: CompanyCourse.Picture) -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.lg, style: .continuous)

    return Color.muted
      .overlay {
        if let images {
          ArtworkImage(loader: images, token: nil, url: picture.url) { phase in
            if case .loaded(let image) = phase { cropped(image, as: picture) } else { Color.clear }
          }
        }
      }
      .frame(width: photoSide, height: photoSide)
      .clipShape(shape)
      .overlay { shape.strokeBorder(.border) }
  }

  @ViewBuilder private func cropped(
    _ image: Image, as picture: CompanyCourse.Picture
  ) -> some View {
    if let size = picture.size {
      let part = picture.frame.cropped(to: 1, of: size)
      let whole = part.pictureSize(filling: CGSize(width: photoSide, height: photoSide))

      image
        .resizable()
        .frame(width: whole.width, height: whole.height)
        .offset(x: -part.x * whole.width, y: -part.y * whole.height)
        .frame(width: photoSide, height: photoSide, alignment: .topLeading)
    } else {
      image.resizable().scaledToFill()
    }
  }
}

private struct ThinIcon: View {
  private static let grid = 24.0
  private static let width = 1.5

  let line: String

  var body: some View {
    Canvas { context, size in
      let scale = size.width / Self.grid
      context.scaleBy(x: scale, y: scale)
      context.stroke(
        svg(line), with: .foreground,
        style: StrokeStyle(lineWidth: Self.width, lineCap: .round, lineJoin: .round))
    }
    .foregroundStyle(Color(.foreground))
  }
}
