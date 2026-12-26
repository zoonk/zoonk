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
  var today: String?

  @ScaledMetric(relativeTo: .title) private var pageWidth = 96.0
  @ScaledMetric(relativeTo: .body) private var rowWidth = 56.0

  var body: some View {
    let isPage = size == .page
    let shape = RoundedRectangle(cornerRadius: isPage ? 16 : 12, style: .continuous)
    let parts = PlanDate.leaf(isoDate, today: today)

    VStack(spacing: 0) {
      VStack(spacing: 2) {
        Text(parts.month)

        if let year = parts.year {
          Text(year)
        }
      }
      .typeStyle(
        TypeStyle(
          size: isPage ? 12 : 10, relativeTo: .caption2, weight: .regular, tracking: 0.06,
          face: .mono)
      )
      .foregroundStyle(soon ? Color.warningText : .mutedForeground)
      .frame(maxWidth: .infinity)
      .padding(.vertical, isPage ? 6 : 4)
      .background(soon ? Color.warning.opacity(0.15) : Color.surface3.opacity(0.6))

      Text(parts.day)
        .typeStyle(
          TypeStyle(
            size: isPage ? 44 : 20, relativeTo: isPage ? .largeTitle : .title3, weight: .semibold,
            tracking: isPage ? -0.03 : -0.02, isTabular: true)
        )
        .foregroundStyle(Color(.foreground))
        .padding(.vertical, isPage ? 6 : 4)

      Text(parts.weekday)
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
    .accessibilityLabel(
      Text(today.map { PlanDate.longDay(isoDate, today: $0) } ?? PlanDate.longText(isoDate)))
  }
}
