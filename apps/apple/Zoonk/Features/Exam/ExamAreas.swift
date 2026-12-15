import SwiftUI

/// An exam area's color, from the API: one per goal, so an area is the same dot on every page.
/// `general`, and a key this version doesn't know, take the default mark.
struct ExamAreaColor: Hashable, Decodable, Sendable {
  let subject: CourseCategory?

  init(key: String?) {
    subject = key.flatMap(CourseCategory.init(rawValue:))
  }

  init(from decoder: any Decoder) throws {
    self.init(key: try decoder.singleValueContainer().decode(String.self))
  }
}

/// Main's `AreaDot`: an exam area's hue.
struct AreaDot: View {
  let color: ExamAreaColor?

  @ScaledMetric(relativeTo: .body) private var size = 10.0

  var body: some View {
    Circle()
      .fill(SubjectColors(color?.subject).mark)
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
  var previous: Double?

  var body: some View {
    let span = max - min
    let start = span > 0 ? Swift.min(1, Swift.max(0, (low - min) / span)) : 0
    let end = span > 0 ? Swift.min(1, Swift.max(start, (high - min) / span)) : 1
    let left = Swift.min(start, 0.98)
    let width = Swift.max(0.02, end - left)

    VStack(spacing: 8) {
      Canvas { context, canvas in
        let track = Path(
          roundedRect: CGRect(origin: .zero, size: canvas), cornerRadius: canvas.height / 2)
        context.fill(track, with: .color(.muted))
        context.fill(
          Path(
            roundedRect: CGRect(
              x: left * canvas.width, y: 0,
              width: width * canvas.width, height: canvas.height),
            cornerRadius: canvas.height / 2),
          with: .color(.success))
        if let previous, span > 0 {
          let x = Swift.min(1, Swift.max(0, (previous - min) / span)) * (canvas.width - 2)
          context.fill(Path(CGRect(x: x, y: 0, width: 2, height: canvas.height)), with: .foreground)
        }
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
