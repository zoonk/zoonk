import CoreImage
import SwiftUI

final class LessonPicture: Sendable {
  let color: UIImage
  let drawing: UIImage

  private static let context = CIContext(options: [
    .workingColorSpace: CGColorSpace(name: CGColorSpace.sRGB)!,
    .cacheIntermediates: false,
  ])

  /// Make the mask from the original pixels. At row size the fine outlines have already
  /// blended into the colored fills and would disappear.
  nonisolated init?(_ image: UIImage) {
    guard let source = CIImage(image: image) else { return nil }

    let mask = source.applyingFilter(
      "CIColorMatrix",
      parameters: [
        "inputAVector": CIVector(x: -5, y: -5, z: -5, w: 2)
      ])
    guard let result = Self.context.createCGImage(mask, from: source.extent) else { return nil }
    color = image
    drawing = UIImage(cgImage: result).withRenderingMode(.alwaysTemplate)
  }

  func image(inColor: Bool, ink: Color = Color(.foreground)) -> some View {
    Image(uiImage: inColor ? color : drawing)
      .resizable()
      .scaledToFit()
      .foregroundStyle(ink)
      .accessibilityHidden(true)
  }
}
