import SwiftUI

/// Main's `BrandMark`: a company's own icon in the app's tile shape, or its initials on its color
/// when it has none. A brand nobody claimed keeps quiet letters, so it never looks like the
/// company's own mark. Its name sits beside it, so the mark says nothing to VoiceOver.
struct CompanyMark: View {
  let brand: Brand
  /// One larger letter, where two are too small to read.
  private let isTiny: Bool

  @Environment(\.imageLoader) private var images
  @Environment(\.displayScale) private var displayScale
  @ScaledMetric private var size: Double

  init(_ brand: Brand, size: Double = 40) {
    self.brand = brand
    isTiny = size < 24
    _size = ScaledMetric(wrappedValue: size, relativeTo: .body)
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
          case .loading where !isTiny:
            Color.muted
          case .loading, .failed:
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
    Text(verbatim: isTiny ? String(brand.initials.prefix(1)) : brand.initials)
      .typeStyle(
        TypeStyle(size: size * (isTiny ? 0.66 : 0.42), relativeTo: .body, weight: .semibold)
      )
      // The tile already grows with Dynamic Type, so its letters only follow the tile.
      .dynamicTypeSize(.large)
      .foregroundStyle(ink)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(fill)
  }

  private var fill: Color {
    switch brand.kind {
    case .unrecognized, .zoonk: .muted
    case .company:
      brand.color.map { Color(.sRGB, red: $0.red, green: $0.green, blue: $0.blue) }
        ?? Color(.foreground)
    }
  }

  private var ink: Color {
    switch brand.kind {
    case .unrecognized, .zoonk: Color(.foreground)
    case .company: brand.color.map { $0.takesBlackInk ? .black : .white } ?? Color(.background)
    }
  }
}
