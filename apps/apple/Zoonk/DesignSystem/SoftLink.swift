import SwiftUI

private let linkUnderline = Color(
  UIColor { traits in
    UIColor(resource: .foreground).resolvedColor(with: traits)
      .withAlphaComponent(traits.accessibilityContrast == .high ? 1 : 0.3)
  })

extension Text.LineStyle {
  static var softLink: Self { Self(pattern: .solid, color: linkUnderline) }
}

extension View {
  func softLink() -> some View {
    underline(color: linkUnderline)
  }
}
