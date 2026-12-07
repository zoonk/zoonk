import SwiftUI

/// Main's `WeekdayToggle` row, for the days a learner studies: the week's seven days as round
/// toggles under their first letter, Monday to Sunday as the plan's week runs in every language. A
/// study day is filled with ink, a day off a dashed ring with its letter faint, so the week reads at
/// a glance. VoiceOver reads each as a switch named for its whole weekday. Where seven don't fit at
/// full size the circles shrink and stay round; where a letter no longer fits its circle, at the
/// largest text sizes, the days are a list of switches instead, one row each. A weekday is 0 for
/// Sunday to 6 for Saturday, as the plan counts them. Put it in a `Section`, so the list's rows are
/// the section's.
struct WeekdayToggles: View {
  let isOn: (Int) -> Bool
  let onToggle: (Int, Bool) -> Void
  var isEnabled: (Int) -> Bool = { _ in true }

  @Environment(\.dynamicTypeSize) private var typeSize
  @Environment(\.legibilityWeight) private var legibility

  /// The room a row has, the same for the circles and the list, so either one measures it.
  @State private var width: CGFloat?

  var body: some View {
    if showsRow {
      // Main's `justify-between`: the first day at the start, the last at the end.
      HStack(spacing: 0) {
        ForEach(ScheduleTime.mondayFirst, id: \.self) { weekday in
          if weekday != ScheduleTime.mondayFirst.first {
            Spacer(minLength: Self.gap)
          }

          Toggle(Self.letter(weekday), isOn: binding(weekday))
            .toggleStyle(DayCircle(diameter: Self.diameter(width: width)))
            .accessibilityRepresentation {
              Toggle(PlanDate.weekdayName(number: weekday, label: true), isOn: binding(weekday))
            }
            .disabled(!isEnabled(weekday))
        }
      }
      .frame(maxWidth: Self.widest)
      .layoutCellControl("toggles")
      .frame(maxWidth: .infinity, alignment: .leading)
      .measuresRow($width)
    } else {
      ForEach(ScheduleTime.mondayFirst, id: \.self) { weekday in
        SettingToggle(
          isOn: binding(weekday),
          title: Text(verbatim: PlanDate.weekdayName(number: weekday, label: true))
        )
        .disabled(!isEnabled(weekday))
        .measuresRow($width)
      }
    }
  }

  /// A row until the row's width is known.
  private var showsRow: Bool {
    guard let width else {
      return true
    }

    return Self.fitsRow(width: width, typeSize: typeSize, legibility: legibility)
  }

  private func binding(_ weekday: Int) -> Binding<Bool> {
    Binding(get: { isOn(weekday) }, set: { onToggle(weekday, $0) })
  }

  private static let gap: CGFloat = 4
  /// Main's `max-w-sm`: past it the week keeps its size instead of spreading across a wide pane.
  private static let widest: CGFloat = 384
  /// The most a circle grows to, the height of a large control.
  private static let largest: CGFloat = 44
  private static let padding: CGFloat = 4

  /// Each day's circle in a row this wide: as large as a control, smaller where seven don't fit.
  static func diameter(width: CGFloat?) -> CGFloat {
    guard let width else {
      return largest
    }

    return min(largest, (min(width, widest) - gap * 6) / 7)
  }

  /// Whether every day's letter fits its circle in a row this wide; if not, the list.
  static func fitsRow(
    width: CGFloat, typeSize: DynamicTypeSize, legibility: LegibilityWeight?,
    locale: Locale = .appLanguage
  ) -> Bool {
    let font = TypeStyle.rowTitle.uiFont(typeSize, legibility: legibility)
    let room = diameter(width: width) - padding * 2

    return font.lineHeight <= diameter(width: width)
      && ScheduleTime.mondayFirst.allSatisfy { weekday in
        let letter = Self.letter(weekday, locale: locale)
        return ceil((letter as NSString).size(withAttributes: [.font: font]).width) <= room
      }
  }

  static func letter(_ weekday: Int, locale: Locale = .appLanguage) -> String {
    PlanDate.weekdayName(number: weekday, narrow: true, label: true, locale: locale)
  }
}

/// Main's round `WeekdayToggle`: filled with ink on, a dashed ring off.
private struct DayCircle: ToggleStyle {
  let diameter: CGFloat

  func makeBody(configuration: Configuration) -> some View {
    Button {
      configuration.isOn.toggle()
    } label: {
      configuration.label
    }
    .buttonStyle(DayCircleButton(isOn: configuration.isOn, diameter: diameter))
  }
}

private struct DayCircleButton: ButtonStyle {
  let isOn: Bool
  let diameter: CGFloat

  @Environment(\.isEnabled) private var isEnabled

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .typeStyle(.rowTitle)
      .lineLimit(1)
      .fixedSize()
      .foregroundStyle(isOn ? Color(.systemBackground) : .mutedForeground)
      .frame(width: diameter, height: diameter)
      .background {
        if isOn {
          Circle().fill(Color(.foreground).opacity(configuration.isPressed ? 0.9 : 1))
        } else {
          Circle().fill(configuration.isPressed ? Color.muted : .clear)
        }
      }
      .overlay {
        if !isOn {
          Circle().strokeBorder(Color.faint, style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
        }
      }
      .frame(minHeight: 44)
      .contentShape(Rectangle())
      .opacity(isEnabled ? 1 : 0.5)
  }
}

extension View {
  fileprivate func measuresRow(_ width: Binding<CGFloat?>) -> some View {
    onGeometryChange(for: CGFloat.self, of: \.size.width) { width.wrappedValue = $0 }
  }
}
