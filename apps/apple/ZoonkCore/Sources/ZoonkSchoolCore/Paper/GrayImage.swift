import Foundation

// This folder is `packages/paper-scan` line by line, so what a phone reads is what the web reads.
// Change the reader there first, with its bench, then here and on Android. Its pictures are every
// reader's tests.

/// A picture's brightness, a byte a pixel, row by row.
public final class GrayImage: @unchecked Sendable {
  public let width: Int
  public let height: Int
  /// Written only as it's made. A camera's frame is read about a million times, each without asking
  /// whether it's inside.
  let pixels: UnsafeMutableBufferPointer<UInt8>

  /// `fill` writes every pixel once.
  public init(width: Int, height: Int, fill: (UnsafeMutableBufferPointer<UInt8>) -> Void) {
    precondition(width > 1 && height > 1, "A picture has pixels to read between")
    self.width = width
    self.height = height
    pixels = .allocate(capacity: width * height)
    pixels.initialize(repeating: 0)
    fill(pixels)
  }

  public convenience init(_ data: [UInt8], width: Int, height: Int) {
    precondition(data.count == width * height, "A picture has a byte for each pixel")
    self.init(width: width, height: height) { pixels in _ = pixels.update(fromContentsOf: data) }
  }

  deinit { pixels.deallocate() }

  /// From 0 to 255.
  @inline(__always)
  public subscript(at: Int) -> Int { Int(pixels[at]) }

  /// Pixel centers sit at whole coordinates. Outside the picture, the nearest edge pixel answers.
  @inline(__always)
  func sample(_ x: Double, _ y: Double) -> Double {
    // In this order what isn't a number is 0.
    let inX = min(max(0, x), Double(width) - 1.001)
    let inY = min(max(0, y), Double(height) - 1.001)
    let left = inX.rounded(.down)
    let top = inY.rounded(.down)
    let fx = inX - left
    let fy = inY - top
    let at = Int(top) * width + Int(left)
    let above = Double(self[at]) * (1 - fx) + Double(self[at + 1]) * fx
    let below = Double(self[at + width]) * (1 - fx) + Double(self[at + width + 1]) * fx
    return above * (1 - fy) + below * fy
  }
}

public struct PaperPoint: Hashable, Sendable {
  public let x: Double
  public let y: Double

  public init(_ x: Double, _ y: Double) {
    self.x = x
    self.y = y
  }
}

func halve(_ image: GrayImage) -> GrayImage {
  let width = image.width >> 1
  let height = image.height >> 1

  return GrayImage(width: width, height: height) { small in
    for y in 0..<height {
      let top = 2 * y * image.width
      let bottom = top + image.width

      for x in 0..<width {
        let left = 2 * x
        let sum =
          image[top + left] + image[top + left + 1] + image[bottom + left]
          + image[bottom + left + 1]
        small[y * width + x] = UInt8((sum + 2) >> 2)
      }
    }
  }
}

/// The nearest whole number, a half going up, as the web rounds.
@inline(__always)
func roundUp(_ value: Double) -> Int { Int((value + 0.5).rounded(.down)) }

extension Comparable {
  @inline(__always)
  func clamped(_ low: Self, _ high: Self) -> Self { min(max(low, self), high) }
}
