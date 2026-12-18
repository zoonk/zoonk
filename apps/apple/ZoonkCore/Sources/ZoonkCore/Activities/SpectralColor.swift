import Foundation

/// Core's `spectralColor`: the sRGB color of a wavelength of visible light, from Dan Bruton's stops,
/// so every platform draws the same violet, teal or red for the same line, and a line's color always
/// matches its place on the strip.
public enum SpectralColor {
  public struct RGB: Hashable, Sendable {
    public let red: Int
    public let green: Int
    public let blue: Int
  }

  private typealias Stop = (nm: Double, values: [Double])

  /// Red, green and blue as visible light runs from violet to deep red.
  private static let channelStops: [Stop] = [
    (380, [1, 0, 1]), (440, [0, 0, 1]), (490, [0, 1, 1]), (510, [0, 1, 0]), (580, [1, 1, 0]),
    (645, [1, 0, 0]), (780, [1, 0, 0]),
  ]

  /// Eyes see the ends of the spectrum dimmer, so its first and last stretches fade.
  private static let brightnessStops: [Stop] = [(380, [0.3]), (420, [1]), (700, [1]), (780, [0.3])]

  private static let gamma = 0.8
  private static let channelMax = 255.0

  private static func interpolate(_ stops: [Stop], _ nm: Double) -> [Double] {
    let after = stops.firstIndex { $0.nm >= nm } ?? -1
    let upperIndex = max(after, 1)
    let upper = stops.indices.contains(upperIndex) ? stops[upperIndex] : stops[stops.count - 1]
    let lower = stops[upperIndex - 1]
    let share = upper.nm == lower.nm ? 0 : min(1, max(0, (nm - lower.nm) / (upper.nm - lower.nm)))

    return lower.values.enumerated().map { index, value in
      value + (upper.values[index] - value) * share
    }
  }

  public static func color(nm: Double) -> RGB {
    let brightness = interpolate(brightnessStops, nm).first ?? 1
    let channels = interpolate(channelStops, nm).map {
      Int((channelMax * pow($0 * brightness, gamma)).rounded(.toNearestOrAwayFromZero))
    }

    return RGB(red: channels[0], green: channels[1], blue: channels[2])
  }
}
