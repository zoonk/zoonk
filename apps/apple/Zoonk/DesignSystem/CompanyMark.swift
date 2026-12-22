import SwiftUI

/// Main's `BrandMark`: a company's own icon in the app's tile shape, or its initials on its color
/// when it has none. A brand nobody claimed keeps quiet letters, so it never looks like the
/// company's own mark. Its name sits beside it, so the mark says nothing to VoiceOver.
struct CompanyMark: View {
  let brand: Brand

  @Environment(\.imageLoader) private var images
  @Environment(\.displayScale) private var displayScale
  @ScaledMetric(relativeTo: .body) private var size = 40.0

  init(_ brand: Brand) {
    self.brand = brand
  }

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: size * 0.22, style: .continuous)

    Group {
      if let logo = brand.logoURL, let images {
        // A company's logo is public, so its request carries no session.
        ArtworkImage(loader: images, token: nil, url: logo) { phase in
          switch phase {
          case .loaded(let image):
            image
              .resizable()
              .scaledToFit()
              .frame(width: size, height: size)
              .background(.white)
          case .loading:
            Color.muted
          case .failed:
            letters
          }
        }
        .overlay {
          shape.strokeBorder(Color(.foreground).opacity(0.1), lineWidth: 1 / displayScale)
        }
      } else {
        letters
      }
    }
    .frame(width: size, height: size)
    .clipShape(shape)
    .accessibilityHidden(true)
  }

  private var letters: some View {
    Text(verbatim: brand.initials)
      .typeStyle(TypeStyle(size: size * 0.42, relativeTo: .body, weight: .semibold))
      // The tile already grows with Dynamic Type, so its letters only follow the tile.
      .dynamicTypeSize(.large)
      .foregroundStyle(ink)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(fill)
  }

  private var fill: Color {
    switch brand.kind {
    case .zoonk: .muted
    case .company:
      brand.color.map { Color(.sRGB, red: $0.red, green: $0.green, blue: $0.blue) }
        ?? Color(.foreground)
    }
  }

  private var ink: Color {
    switch brand.kind {
    case .zoonk: Color(.foreground)
    case .company: brand.color.map { $0.takesBlackInk ? .black : .white } ?? Color(.background)
    }
  }
}
