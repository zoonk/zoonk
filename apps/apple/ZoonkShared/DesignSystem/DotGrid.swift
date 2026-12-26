import SwiftUI

extension GraphicsContext {
  func fillDots(size: CGSize, spacing: CGFloat, radius: CGFloat, with shading: Shading) {
    var dots = Path()

    for x in stride(from: spacing / 2, through: size.width, by: spacing) {
      for y in stride(from: spacing / 2, through: size.height, by: spacing) {
        dots.addEllipse(
          in: CGRect(x: x - radius, y: y - radius, width: radius * 2, height: radius * 2))
      }
    }

    fill(dots, with: shading)
  }
}
