import SwiftUI

/// The name beside the mark is its VoiceOver label.
struct CompanyMark: View {
  private let brand: Brand?
  private let product: ProductSummary?
  /// Somewhere with no page of its own, by its name.
  private let place: String?
  /// One larger letter, where two are too small to read.
  private let isTiny: Bool
  /// Its letters have to be read by everybody, and not only look right on its color.
  private var isReadable = false

  @Environment(\.imageLoader) private var images
  @Environment(\.displayScale) private var displayScale
  @Environment(\.colorScheme) private var colorScheme
  @ScaledMetric private var scaled: Double
  /// Nobody reads a logo, so with the largest text it stops growing before its name does.
  private let most: Double

  private var size: Double { min(scaled, most) }

  init(_ brand: Brand, size: Double = 40) {
    self.brand = brand
    product = nil
    place = nil
    isTiny = size < 24
    most = size * Self.mostGrowth
    _scaled = ScaledMetric(wrappedValue: size, relativeTo: .body)
  }

  init(_ product: ProductSummary, size: Double = 40) {
    self.product = product
    brand = nil
    place = nil
    isTiny = size < 24
    most = size * Self.mostGrowth
    _scaled = ScaledMetric(wrappedValue: size, relativeTo: .body)
  }

  /// The first letter of a place nobody runs a page for, quieter than a company's.
  init(place: String, size: Double = 40) {
    self.place = place
    brand = nil
    product = nil
    isTiny = size < 24
    most = size * Self.mostGrowth
    _scaled = ScaledMetric(wrappedValue: size, relativeTo: .body)
  }

  private static let mostGrowth = 1.6

  func readable() -> CompanyMark {
    var mark = self
    mark.isReadable = true
    return mark
  }

  private var initials: String {
    guard let brand else { return String((place ?? product?.name ?? "").prefix(1)).uppercased() }
    return isTiny ? String(brand.initials.prefix(1)) : brand.initials
  }
  var body: some View {
    let shape = RoundedRectangle(cornerRadius: size * 0.22, style: .continuous)

    Group {
      if let logo = product?.imageURL ?? brand?.logoURL, let images {
        // A company's logo is public, so its request carries no session.
        ArtworkImage(loader: images, token: nil, url: logo) { phase in
          switch phase {
          case .loaded(let image):
            image
              .resizable()
              .aspectRatio(contentMode: product == nil ? .fit : .fill)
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
    Text(verbatim: initials)
      .typeStyle(
        TypeStyle(size: size * (isTiny ? 0.66 : 0.42), relativeTo: .body, weight: .semibold)
      )
      // The tile already grows with Dynamic Type, so its letters only follow the tile.
      .dynamicTypeSize(.large)
      .foregroundStyle(ink)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(fill)
      .overlay {
        if brand?.color != nil && colorScheme == .dark {
          RoundedRectangle(cornerRadius: size * 0.22, style: .continuous).strokeBorder(
            .white.opacity(0.12), lineWidth: 1 / displayScale)
        }
      }
  }

  private var fill: Color {
    guard let brand else { return .muted }
    return brand.color.map { Color(.sRGB, red: $0.red, green: $0.green, blue: $0.blue) }
      ?? Color(.foreground)
  }

  private var ink: Color {
    guard let brand else { return place == nil ? Color(.foreground) : .mutedForeground }
    return brand.color.map { (isReadable ? $0.readsInBlack : $0.takesBlackInk) ? .black : .white }
      ?? Color(.background)
  }
}
