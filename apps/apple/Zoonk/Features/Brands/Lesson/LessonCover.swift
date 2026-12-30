import SwiftUI

/// A lesson's real picture on a card, cut to the card's shape.
struct LessonCover: View {
  static let aspectRatio = 1.5

  @Environment(\.displayScale) private var displayScale
  @Environment(\.imageLoader) private var images

  let cover: CompanyCourse.Cover

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)

    Color.muted
      .aspectRatio(Self.aspectRatio, contentMode: .fit)
      .overlay {
        if let images {
          ArtworkImage(loader: images, token: nil, url: cover.url) { phase in
            if case .loaded(let picture) = phase { cropped(picture) } else { Color.clear }
          }
        }
      }
      .clipShape(shape)
      .overlay { shape.strokeBorder(.border, lineWidth: 1 / displayScale) }
      .accessibilityHidden(true)
  }

  @ViewBuilder private func cropped(_ picture: Image) -> some View {
    if let size = cover.size {
      let part = cover.frame.cropped(to: Self.aspectRatio, of: size)

      GeometryReader { proxy in
        let whole = part.pictureSize(filling: proxy.size)
        picture
          .resizable()
          .frame(width: whole.width, height: whole.height)
          .offset(x: -part.x * whole.width, y: -part.y * whole.height)
      }
    } else {
      picture.resizable().scaledToFill()
    }
  }
}
