import SwiftUI
import UIKit

/// The exam date sheet's month grid. SwiftUI's graphical `DatePicker` always draws a picked day, so a
/// sheet with no date would look as if one were chosen; UIKit's calendar picks nothing until the
/// learner does, marks today with its tint and no fill, and opens on the month it's given. Days are
/// read in UTC, as `PlanDate` reads them.
struct ExamCalendar: UIViewRepresentable {
  @Binding var selection: Date?
  /// The month it opens on.
  let month: Date
  let bounds: ClosedRange<Date>

  func makeUIView(context: Context) -> UICalendarView {
    let view = UICalendarView()
    view.calendar = Self.calendar
    view.locale = .appLanguage
    view.fontDesign = .default
    view.availableDateRange = DateInterval(start: bounds.lowerBound, end: bounds.upperBound)
    view.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)

    let single = UICalendarSelectionSingleDate(delegate: context.coordinator)
    single.selectedDate = selection.map(components)
    view.selectionBehavior = single
    view.visibleDateComponents = Self.calendar.dateComponents(
      [.calendar, .year, .month], from: selection ?? month)

    return view
  }

  func updateUIView(_ view: UICalendarView, context: Context) {
    context.coordinator.selection = $selection

    guard let single = view.selectionBehavior as? UICalendarSelectionSingleDate else { return }
    let wanted = selection.map(components)

    if single.selectedDate.flatMap(Self.calendar.date(from:)) != selection {
      single.setSelected(wanted, animated: false)
    }
  }

  func sizeThatFits(_ proposal: ProposedViewSize, uiView: UICalendarView, context: Context)
    -> CGSize?
  {
    guard let width = proposal.width, width.isFinite else { return nil }

    let fitted = uiView.systemLayoutSizeFitting(
      CGSize(width: width, height: UIView.layoutFittingCompressedSize.height),
      withHorizontalFittingPriority: .required, verticalFittingPriority: .fittingSizeLevel)
    return CGSize(width: width, height: fitted.height)
  }

  func makeCoordinator() -> Coordinator {
    Coordinator(selection: $selection)
  }

  private func components(_ date: Date) -> DateComponents {
    Self.calendar.dateComponents([.calendar, .year, .month, .day], from: date)
  }

  fileprivate static let calendar: Calendar = {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = .gmt
    calendar.locale = .appLanguage
    return calendar
  }()

  final class Coordinator: NSObject, UICalendarSelectionSingleDateDelegate {
    var selection: Binding<Date?>

    init(selection: Binding<Date?>) {
      self.selection = selection
    }

    func dateSelection(
      _ selection: UICalendarSelectionSingleDate, didSelectDate dateComponents: DateComponents?
    ) {
      self.selection.wrappedValue = dateComponents.flatMap { ExamCalendar.calendar.date(from: $0) }
    }
  }
}
