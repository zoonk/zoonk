import SwiftUI

/// Main's `DateLeaf`: a day a learner plans around, drawn as a calendar's leaf: the month on top,
/// the day large, the weekday under. `.page` is the leaf a screen leads with; `soon` rings it in
/// amber, for the day before. VoiceOver reads the date in full. `isoDate` is a day alone
/// ("2027-11-14"), read in UTC so no zone moves it.
struct DateLeaf: View {
  enum Size {
    case row
    case page
  }

  let isoDate: String
  var size = Size.row
  var soon = false

  @ScaledMetric(relativeTo: .title) private var pageWidth = 96.0
  @ScaledMetric(relativeTo: .body) private var rowWidth = 56.0

  private var date: Date? { PlanDate.date(isoDate) }

  var body: some View {
    let isPage = size == .page
    let shape = RoundedRectangle(cornerRadius: isPage ? 16 : 12, style: .continuous)

    VStack(spacing: 0) {
      Text(part(.dateTime.month(.abbreviated)).uppercased())
        .typeStyle(
          TypeStyle(
            size: isPage ? 12 : 10, relativeTo: .caption2, weight: .regular, tracking: 0.06,
            face: .mono)
        )
        .foregroundStyle(soon ? Color.warningText : .mutedForeground)
        .frame(maxWidth: .infinity)
        .padding(.vertical, isPage ? 6 : 4)
        .background(soon ? Color.warning.opacity(0.15) : Color.surface3.opacity(0.6))

      Text(part(.dateTime.day()))
        .typeStyle(
          TypeStyle(
            size: isPage ? 44 : 20, relativeTo: isPage ? .largeTitle : .title3, weight: .semibold,
            tracking: isPage ? -0.03 : -0.02, isTabular: true)
        )
        .foregroundStyle(Color(.foreground))
        .padding(.vertical, isPage ? 6 : 4)

      Text(part(.dateTime.weekday(.abbreviated)))
        .typeStyle(TypeStyle(size: isPage ? 12 : 10, relativeTo: .caption2, weight: .regular))
        .foregroundStyle(.mutedForeground)
        .padding(.bottom, isPage ? 10 : 6)
    }
    .lineLimit(1)
    .minimumScaleFactor(0.8)
    .frame(width: isPage ? pageWidth : rowWidth)
    .background(Color.card)
    .clipShape(shape)
    .overlay {
      shape.strokeBorder(soon ? Color.warning : Color.border)
    }
    .background {
      if soon {
        shape.stroke(Color.warning.opacity(0.25), lineWidth: 6)
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(PlanDate.longText(isoDate)))
  }

  private func part(_ style: Date.FormatStyle) -> String {
    guard let date else { return "" }
    var style = style.locale(.appLanguage)
    style.timeZone = .gmt
    return date.formatted(style)
  }
}
