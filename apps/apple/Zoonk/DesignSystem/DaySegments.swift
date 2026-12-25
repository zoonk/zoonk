import SwiftUI

/// The lessons of a chapter or unit, one equal part each.
struct DaySegments: View {
  enum Segment: Equatable {
    case done
    case current
    case ahead
  }

  static let height = 6.0
  static let gap = 2.0

  @Environment(\.colorSchemeContrast) private var contrast

  let segments: [Segment]

  var body: some View {
    HStack(spacing: Self.gap) {
      ForEach(Array(segments.enumerated()), id: \.offset) { _, segment in
        mark(segment)
      }
    }
    .frame(height: Self.height)
    .accessibilityHidden(true)
  }

  @ViewBuilder
  private func mark(_ segment: Segment) -> some View {
    let shape = RoundedRectangle(cornerRadius: 3, style: .continuous)

    switch segment {
    case .done: shape.fill(.success)
    case .current: shape.strokeBorder(.success, lineWidth: 1.5)
    case .ahead: shape.fill(Color.studyTrack(contrast))
    }
  }
}
