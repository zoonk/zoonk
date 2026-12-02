import SwiftUI

/// Main's `getAreaSubjects`: an exam's areas carry no course subject, so each takes a hue from its
/// name, and the same area is the same dot on every page whichever others it's listed with. Two
/// that would share one take the next free hue, in the order given.
enum ExamAreas {
  /// Hues far apart on the wheel; nil is `general`.
  private static let hues: [CourseCategory?] = [
    .languages, nil, .geography, .health, .business, .math, .history, .tech,
  ]

  static func subjects(_ names: [String]) -> [String: CourseCategory?] {
    var taken = Set<Int>()
    var subjects: [String: CourseCategory?] = [:]

    for name in names where subjects[name] == nil {
      let preferred = hashSeed(name) % hues.count
      let hue =
        (0..<hues.count).map { (preferred + $0) % hues.count }.first { !taken.contains($0) }
        ?? preferred

      taken.insert(hue)
      subjects[name] = hues[hue]
    }

    return subjects
  }

  /// Main's `hashSeed`: each UTF-16 position's code point, as JavaScript's `codePointAt` reads it.
  static func hashSeed(_ text: String) -> Int {
    let units = Array(text.utf16)
    var hash = 0

    for (index, unit) in units.enumerated() {
      var code = Int(unit)

      if UTF16.isLeadSurrogate(unit), index + 1 < units.count,
        UTF16.isTrailSurrogate(units[index + 1])
      {
        code = 0x10000 + ((Int(unit) - 0xD800) << 10) + (Int(units[index + 1]) - 0xDC00)
      }

      hash = (hash * 31 + code) % 2_147_483_647
    }

    return hash
  }
}

/// Main's `AreaDot`: an exam area's hue.
struct AreaDot: View {
  let subject: CourseCategory?

  @ScaledMetric(relativeTo: .body) private var size = 10.0

  var body: some View {
    Circle()
      .fill(SubjectColors(subject).mark)
      .frame(width: size, height: size)
      .accessibilityHidden(true)
  }
}

/// Main's `BandScale`: where an estimate's range sits on its scale; the wider the band, the less
/// sure the estimate. `.page` is the one a screen leads with, the scale's ends written under it.
/// The numbers are read elsewhere, so it's drawn only.
struct BandScale: View {
  enum Size {
    case row
    case page
  }

  let low: Double
  let high: Double
  let min: Double
  let max: Double
  var size = Size.row

  var body: some View {
    let span = max - min
    let start = span > 0 ? Swift.min(1, Swift.max(0, (low - min) / span)) : 0
    let width = span > 0 ? Swift.max(0.02, (high - low) / span) : 1

    VStack(spacing: 8) {
      Canvas { context, canvas in
        let track = Path(
          roundedRect: CGRect(origin: .zero, size: canvas), cornerRadius: canvas.height / 2)
        context.fill(track, with: .color(.muted))
        context.fill(
          Path(
            roundedRect: CGRect(
              x: start * canvas.width, y: 0,
              width: Swift.min(width, 1 - start) * canvas.width, height: canvas.height),
            cornerRadius: canvas.height / 2),
          with: .color(.success))
      }
      .frame(height: size == .page ? 10 : 6)

      if size == .page {
        HStack {
          Text(MockLabels.number(min))
          Spacer()
          Text(MockLabels.number(max))
        }
        .typeStyle(.data)
        .foregroundStyle(.mutedForeground)
      }
    }
    .accessibilityHidden(true)
  }
}
