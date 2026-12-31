import SwiftUI

extension View {
  /// A task's one-line title, cut short rather than wrapped, on the screen's middle. The system
  /// keeps its name for VoiceOver and Back even when the body already shows it or the toolbar runs
  /// vertically. A lesson holds room for its actions while waiting, so its title stays put when the
  /// bookmark and menu arrive.
  @ViewBuilder
  func taskTitle(_ title: Text, isShown: Bool = true, reservesActions: Bool = false) -> some View {
    if isShown {
      modifier(TaskTitleToolbar(title: title, name: title, reservesActions: reservesActions))
    } else {
      barName(title)
    }
  }

  /// A task whose title shows on some of its screens only, such as a test's questions: with nil,
  /// `name` names the screen for the system, and the bar shows it as its own title unless the
  /// screen also removes `.title` from its toolbar.
  func taskTitle(
    _ title: Text?, name: Text, style: TypeStyle = .rowTitle, reservesActions: Bool = false
  ) -> some View {
    modifier(
      TaskTitleToolbar(title: title, name: name, style: style, reservesActions: reservesActions))
  }

  /// Main's `StepsTitle`: a result's name in the bar's middle with its steps' dots under it.
  @ViewBuilder
  func stepsTitle(_ title: String?, dots: StepDots?) -> some View {
    if let title {
      modifier(TaskTitleToolbar(title: Text(title), name: Text(title), dots: dots))
    } else {
      taskProgressBar(dots)
    }
  }

  /// A task's close in its toolbar, the item the bar keeps when it runs out of room (iPhone Duo's
  /// short vertical bar can), so leaving never hides in the overflow menu.
  func taskClose<Close: View>(@ViewBuilder _ close: () -> Close) -> some View {
    modifier(TaskCloseToolbar(close: close()))
  }

  /// Esc lets go of something the screen holds (a picked match card) while `isHeld`, instead of
  /// leaving: main's board takes Esc ahead of the ✕. The task's close gives up its Esc meanwhile.
  func holdsEscape(_ isHeld: Bool, cancel: @escaping () -> Void) -> some View {
    // iOS gives a button in a `background` no keyboard shortcut, so this one sits beside the content.
    ZStack {
      self

      if isHeld {
        Button(action: cancel) { EmptyView() }
          .keyboardShortcut(.cancelAction)
          .frame(width: 0, height: 0)
          .opacity(0)
          .accessibilityHidden(true)
      }
    }
    .preference(key: EscapeHoldKey.self, value: isHeld)
  }

  /// A task close's Esc, which it gives up while the screen holds Esc (`holdsEscape`).
  func leavesOnEscape() -> some View {
    modifier(LeavesOnEscape())
  }

  /// A screen's own options in the toolbar's "…" menu: the system's overflow menu on iOS 27, which
  /// also takes what a short bar can't fit, and a menu of its own before it. A Mac gets the menu of
  /// its own too, since there the system's never gets past "Loading…" (macOS 27.3).
  func taskOptions<Actions: View>(
    isShown: Bool = true, label: Text, @ViewBuilder _ actions: () -> Actions
  ) -> some View {
    modifier(TaskOptionsToolbar(isShown: isShown, label: label, actions: actions().menuSwitches()))
  }

  func pageOptions<Actions: View>(
    inHeader: Bool, label: Text, @ViewBuilder actions: () -> Actions
  ) -> some View {
    let items = actions().menuSwitches()
    let menu = Menu {
      items
    } label: {
      Label {
        label
      } icon: {
        Image(systemName: "ellipsis")
      }
      .labelStyle(.iconOnly)
    }
    .buttonStyle(.ghost.icon.endsRow)
    .controlSize(.small)

    return taskOptions(isShown: !inHeader, label: label) { items }
      .environment(\.pageOptions, inHeader ? AnyView(menu) : nil)
  }

  /// A screen's own main action (the lesson's Ask, the Plan's Adjust plan), which the bar keeps
  /// when it runs out of room instead of moving it into the overflow menu.
  func taskAction<Action: View>(isShown: Bool = true, @ViewBuilder _ action: () -> Action)
    -> some View
  {
    modifier(TaskActionToolbar(isShown: isShown, action: action()))
  }
}

private struct TaskTitleToolbar: ViewModifier {
  @Environment(\.isToolbarVertical) private var isToolbarVertical
  @Environment(\.layoutDirection) private var layoutDirection
  /// The screen's edges and the room the bar gives the title, both across the window.
  @State private var screen: ClosedRange<CGFloat>?
  @State private var room: ClosedRange<CGFloat>?

  let title: Text?
  /// What the system calls the screen (VoiceOver, the window, Back's menu): the title when it shows.
  let name: Text
  var style = TypeStyle.rowTitle
  var reservesActions = false
  var dots: StepDots?

  /// The bookmark and menu together, including the bar's padding.
  private var reservedSide: CGFloat { reservesActions ? 127 : 0 }

  /// Capped like the system's bar title: past it, a long press shows the whole title large.
  private func heading(_ title: Text) -> some View {
    VStack(spacing: 6) {
      title
        .typeStyle(style)
        .lineLimit(1)
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
        .accessibilityAddTraits(.isHeader)
        .accessibilityShowsLargeContentViewer { title }

      dots
    }
  }

  /// How far the title's room starts and ends from the screen's edges, in reading order.
  private var gaps: (leading: CGFloat, trailing: CGFloat) {
    guard let screen, let room else { return (0, 0) }
    let left = room.lowerBound - screen.lowerBound
    let right = screen.upperBound - room.upperBound
    return layoutDirection == .rightToLeft ? (right, left) : (left, right)
  }

  /// Evens out the two sides, so a title that fits sits on the screen's middle, as main's does.
  private var centered: (leading: CGFloat, trailing: CGFloat) {
    let side = max(gaps.leading, gaps.trailing, reservedSide)
    return (side - gaps.leading, side - gaps.trailing)
  }

  func body(content: Content) -> some View {
    content
      .onGeometryChange(for: ClosedRange<CGFloat>.self) { proxy in
        let frame = proxy.frame(in: .global)
        return frame.minX...frame.maxX
      } action: {
        screen = $0
      }
      .navigationTitle(title ?? name)
      .toolbarTitleDisplayMode(.inline)
      .toolbar {
        if let title, !isToolbarVertical {
          ToolbarItem(placement: .principal) {
            // A longer title takes the room up to the buttons, cut to one line, as main's does.
            ViewThatFits(in: .horizontal) {
              heading(title)
                .fixedSize(horizontal: true, vertical: false)
                .padding(.leading, centered.leading)
                .padding(.trailing, centered.trailing)
              heading(title)
                .padding(.trailing, max(0, reservedSide - gaps.trailing))
            }
            // The bar sizes a title to its ideal width when it first lays it out, and then puts a
            // short one on the screen's middle or after the close. Asking for every width gets it
            // the whole room between the buttons on every layout.
            .frame(idealWidth: UIView.layoutFittingExpandedSize.width, maxWidth: .infinity)
            .onGeometryChange(for: ClosedRange<CGFloat>.self) { proxy in
              let frame = proxy.frame(in: .global)
              return frame.minX...frame.maxX
            } action: {
              room = $0
            }
          }
        }
      }
      // Takes the title item with it.
      .toolbar(removing: isToolbarVertical ? .title : nil)
      .taskProgressBar(isToolbarVertical ? dots : nil)
  }
}

// Each picks its toolbar by system version outside it: an `if #available` inside a toolbar's
// builder loses its item once iPhone Duo unfolds.

private struct TaskCloseToolbar<Close: View>: ViewModifier {
  let close: Close
  @State private var isEscapeHeld = false

  func body(content: Content) -> some View {
    let content = content.onPreferenceChange(EscapeHoldKey.self) { isEscapeHeld = $0 }
    let close = close.environment(\.isEscapeHeld, isEscapeHeld)

    if #available(iOS 27, *) {
      content.toolbar {
        ToolbarItem(placement: .cancellationAction) { close }
          .visibilityPriority(.high)
      }
    } else {
      content.toolbar {
        ToolbarItem(placement: .cancellationAction) { close }
      }
    }
  }
}

private struct EscapeHoldKey: PreferenceKey {
  static let defaultValue = false

  static func reduce(value: inout Bool, nextValue: () -> Bool) {
    value = value || nextValue()
  }
}

extension EnvironmentValues {
  @Entry var isEscapeHeld = false
}

private struct LeavesOnEscape: ViewModifier {
  @Environment(\.isEscapeHeld) private var isEscapeHeld

  func body(content: Content) -> some View {
    content.keyboardShortcut(isEscapeHeld ? nil : .cancelAction)
  }
}

/// Whether the screen shows its own options in the bar, which then has less room for the shell's.
struct ScreenOptionsKey: PreferenceKey {
  static let defaultValue = false

  static func reduce(value: inout Bool, nextValue: () -> Bool) {
    value = value || nextValue()
  }
}

private struct TaskOptionsToolbar<Actions: View>: ViewModifier {
  let isShown: Bool
  let label: Text
  let actions: Actions

  func body(content: Content) -> some View {
    let content = content.preference(key: ScreenOptionsKey.self, value: isShown)

    if #available(iOS 27, *), !ProcessInfo.processInfo.isiOSAppOnMac {
      content.toolbar {
        if isShown {
          ToolbarOverflowMenu { actions }
        }
      }
    } else {
      content.toolbar {
        if isShown {
          ToolbarItem(placement: .primaryAction) {
            Menu {
              actions
            } label: {
              Label {
                label
              } icon: {
                Image(systemName: "ellipsis")
              }
            }
          }
        }
      }
    }
  }
}

private struct TaskActionToolbar<Action: View>: ViewModifier {
  let isShown: Bool
  let action: Action

  func body(content: Content) -> some View {
    if #available(iOS 27, *) {
      content.toolbar {
        if isShown {
          ToolbarItem(placement: .primaryAction) { action }
            .visibilityPriority(.high)
        }
      }
    } else {
      content.toolbar {
        if isShown {
          ToolbarItem(placement: .primaryAction) { action }
        }
      }
    }
  }
}

extension EnvironmentValues {
  /// A task covers the app (main's task screens): what lines up with it keeps the task's column.
  @Entry var isTaskScreen = false

  /// Options drawn beside the page title when the toolbar leaves them out.
  @Entry var pageOptions: AnyView?
}

extension EnvironmentValues {
  var isToolbarVertical: Bool {
    if #available(iOS 27.1, *) {
      toolbarVerticalEdge != nil
    } else {
      false
    }
  }
}
