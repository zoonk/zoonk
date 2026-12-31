import SwiftUI

/// Main's `LessonCoverPicture`: the small square beside a lesson's title, which helps to find it
/// again. One of our drawings, or the lesson's own photo.
struct LessonCover: View {
  @Environment(\.imageLoader) private var images

  let cover: CompanyCourse.Cover?
  let side: CGFloat

  var body: some View {
    Group {
      switch cover {
      case .drawing(let url): LessonArt(url: url, inColor: true, side: side)
      case .picture(let picture): photo(picture)
      case nil: LessonPlaceholder(side: side)
      }
    }
    .frame(width: side, height: side)
    .accessibilityHidden(true)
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
      .clipShape(shape)
      .overlay { shape.strokeBorder(.border) }
  }

  @ViewBuilder private func cropped(
    _ image: Image, as picture: CompanyCourse.Picture
  ) -> some View {
    if let size = picture.size {
      let part = picture.frame.cropped(to: 1, of: size)
      let whole = part.pictureSize(filling: CGSize(width: side, height: side))

      image
        .resizable()
        .frame(width: whole.width, height: whole.height)
        .offset(x: -part.x * whole.width, y: -part.y * whole.height)
        .frame(width: side, height: side, alignment: .topLeading)
    } else {
      image.resizable().scaledToFill()
    }
  }
}
