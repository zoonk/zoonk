import SwiftUI

/// A button whose action is running. From the tap a spinner takes its icon's place, or a list row's
/// end, or covers its label when it has neither; the label stays, so the button never changes size
/// and VoiceOver still reads it. It keeps its look and its focus, and ignores taps until the work
/// ends, so it isn't `disabled`: that would gray it and take it out of keyboard focus. A row whose
/// mark or time shows the spinner places it itself with `coveredBySpinner`.
struct BusyButton<Title: View>: View {
  let isBusy: Bool
  var role: ButtonRole?
  var icon: ActionIcon?
  /// A list row's button, whose words keep the whole row.
  var isRow = false
  let action: () -> Void
  @ViewBuilder let label: Title

  var body: some View {
    Button(role: role) {
      if !isBusy {
        action()
      }
    } label: {
      BusyButtonLabel(isBusy: isBusy, icon: icon, isRow: isRow, label: label)
    }
    .environment(\.isBusy, isBusy)
    .accessibilityBusy(isBusy)
    .preference(key: IsSendingKey.self, value: isBusy)
  }
}

/// Whether a button of this view is sending what's on it.
struct IsSendingKey: PreferenceKey {
  static let defaultValue = false

  static func reduce(value: inout Bool, nextValue: () -> Bool) { value = value || nextValue() }
}

private struct BusyButtonLabel<Title: View>: View {
  @Environment(\.buttonIconBox) private var buttonIconBox

  let isBusy: Bool
  let icon: ActionIcon?
  let isRow: Bool
  let label: Title

  var body: some View {
    if let icon, icon.trails {
      labeled(icon).labelStyle(.trailingIcon)
    } else if let icon {
      // A call site's own label style, such as icon-only, applies here.
      labeled(icon)
    } else if isRow {
      label.spinnerAtEnd(isBusy)
    } else {
      label.coveredBySpinner(isBusy)
    }
  }

  private func labeled(_ icon: ActionIcon) -> some View {
    Label {
      label
    } icon: {
      image(icon)
    }
  }

  /// In a styled button the icon keeps the button's icon box, so the button's gap stays between it
  /// and the words; elsewhere, such as a list row, it takes the row's mark column.
  @ViewBuilder
  private func image(_ icon: ActionIcon) -> some View {
    if let buttonIconBox {
      // A symbol wider than the box, such as one with a badge, shrinks into it as main's 16px icons
      // fit theirs.
      Image(systemName: icon.rawValue)
        .resizable()
        .scaledToFit()
        .frame(width: buttonIconBox, height: buttonIconBox)
        .accessibilityHidden(true)
        .coveredBySpinner(isBusy)
    } else {
      Image(systemName: icon.rawValue)
        .accessibilityHidden(true)
        .markColumn()
        .coveredBySpinner(isBusy)
    }
  }
}

/// What a button's press does, as one symbol per idea, the same idea main and Android show. Each
/// leads its label except `forward`, which trails it, and a busy button's spinner takes its place.
enum ActionIcon: String {
  case addLessons = "text.badge.plus"
  case archive = "archivebox"
  case calendar = "calendar"
  case certificate = "rosette"
  /// Commits what the learner entered or picked: check, confirm, save, apply.
  case check = "checkmark"
  case code = "chevron.left.forwardslash.chevron.right"
  case create = "plus"
  case createAccount = "person.badge.plus"
  case dismiss = "xmark"
  case download = "square.and.arrow.down"
  case explain = "lightbulb"
  /// Shows what was hidden: a practice's solution.
  case reveal = "eye"
  /// Next, continue, see the result: it moves on. A chevron, never an arrow (main's rule 6).
  case forward = "chevron.forward"
  case lesson = "book"
  /// A chapter's, a learner's own and a lesson's map.
  case mindMap = "point.3.connected.trianglepath.dotted"
  /// The app plays without listening.
  case noMicrophone = "mic.slash"
  case notSure = "questionmark.circle"
  case notify = "bell"
  /// Starts or resumes something: a session, a lesson, a test, a mock, a task.
  case play = "play"
  case print = "printer"
  case retry = "arrow.clockwise"
  case send = "paperplane"
  case setDate = "calendar.badge.checkmark"
  case share = "square.and.arrow.up"
  case skip = "forward.end"
  case stop = "stop.circle"
  case undo = "arrow.uturn.backward"

  var trails: Bool { self == .forward }
}

extension EnvironmentValues {
  /// A `BusyButton`'s action is running: a press does nothing, and its style shows neither the press
  /// nor a disabled look.
  @Entry var isBusy = false
  /// The room a styled button with words keeps for its icon (main's 16px, grown with its words); nil
  /// outside one.
  @Entry var buttonIconBox: CGFloat? = nil
}

extension View {
  /// A busy button isn't disabled, so this is how VoiceOver says a press does nothing for now.
  func accessibilityBusy(_ isBusy: Bool) -> some View {
    accessibilityValue(
      Text(
        "In progress", tableName: "DesignSystem",
        comment: "VoiceOver's word for a button whose action is running and ignores presses"),
      isEnabled: isBusy)
  }

  /// While `isBusy`, a small spinner covers this view, which keeps its place and stays readable to
  /// VoiceOver.
  func coveredBySpinner(_ isBusy: Bool, alignment: Alignment = .center) -> some View {
    opacity(isBusy ? 0 : 1)
      // Accessibility leaves out what has no opacity, which would leave a busy button nameless.
      .accessibilityRepresentation { self }
      .overlay(alignment: alignment) {
        if isBusy {
          BusySpinner()
        }
      }
  }

  /// For a row with nothing at its end: while `isBusy`, a small spinner shows at the row's trailing
  /// edge, over the row's own space, so the row keeps its size.
  func spinnerAtEnd(_ isBusy: Bool) -> some View {
    frame(maxWidth: .infinity, alignment: .leading)
      .overlay(alignment: .trailing) {
        if isBusy {
          BusySpinner()
        }
      }
  }
}

private struct BusySpinner: View {
  var body: some View {
    ProgressView()
      .controlSize(.small)
      .tint(ForegroundStyle())
      .accessibilityHidden(true)
  }
}
