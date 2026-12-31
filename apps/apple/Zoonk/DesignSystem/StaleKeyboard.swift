import SwiftUI

extension EnvironmentValues {
  /// The window turned or folded while the keyboard was away, so the safe area a new page opens
  /// with may still hold the keyboard the window had before.
  @Entry fileprivate var isKeyboardStale = false
  /// The keyboard is up, or rising, over the window.
  @Entry var isKeyboardShown = false
  /// The keyboard leaves less height than a screen's top bar, a two-line bottom bar and one line to
  /// write on take, as on an iPhone held sideways. The question and the field it's answered in then
  /// get all of it, and the bars wait for the keyboard to go.
  @Entry var keyboardFillsWindow = false
}

extension View {
  /// Watches the keyboard for `ignoresStaleKeyboard()`, from the window's root so every screen over
  /// it knows.
  func followsKeyboard() -> some View {
    modifier(KeyboardFollower())
  }

  /// Once a keyboard has shown and the window turns, iOS opens every new page, sheet and cover with
  /// the old orientation's keyboard still in its safe area, though it's away (iOS 27.2): the bottom
  /// bar floats a third of the way up until the window turns back. Each page of a navigation stack
  /// reads the keyboard on its own, so this goes on the page, not on the stack.
  func ignoresStaleKeyboard() -> some View {
    modifier(IgnoresStaleKeyboard())
  }

  /// A page's bar at its bottom edge, over the keyboard while one shows. Where the keyboard leaves
  /// the page no height to spare, the bar and the navigation bar wait for it to go
  /// (`keyboardFillsWindow`), with a button beside the page that closes it; a bar that `holdsField`
  /// stays with what's being typed in it.
  func bottomSafeAreaBar<Bar: View>(holdsField: Bool = false, @ViewBuilder _ bar: () -> Bar)
    -> some View
  {
    modifier(BottomSafeAreaBar(holdsField: holdsField, bar: bar()))
      .ignoresStaleKeyboard()
  }
}

extension View {
  /// The top of a page's own header while the navigation bar over it is away for the keyboard: an
  /// iPhone on its side has no safe area there, so it would touch the window's edge.
  func standsInForNavigationBar() -> some View {
    modifier(NavigationBarStandIn())
  }
}

private struct NavigationBarStandIn: ViewModifier {
  @Environment(\.keyboardFillsWindow) private var keyboardFillsWindow
  @Environment(\.isInSheet) private var isInSheet

  func body(content: Content) -> some View {
    content.padding(.top, keyboardFillsWindow && !isInSheet ? 12 : 0)
  }
}

private struct BottomSafeAreaBar<Bar: View>: ViewModifier {
  let holdsField: Bool
  let bar: Bar

  @Environment(\.keyboardFillsWindow) private var keyboardFillsWindow
  @Environment(\.isInSheet) private var isInSheet

  private var leaves: Bool { keyboardFillsWindow && !isInSheet }

  func body(content: Content) -> some View {
    content
      .safeAreaBar(edge: .bottom) {
        if !leaves || holdsField {
          bar
        }
      }
      .safeAreaInset(edge: .trailing, alignment: .bottom, spacing: 0) {
        if leaves, !holdsField {
          HideKeyboardButton()
        }
      }
      .toolbarVisibility(leaves ? .hidden : .automatic, for: .navigationBar)
  }
}

/// The way back to the bars that left for the keyboard. An iPhone's has no key that closes it, and
/// where Return starts a line only a drag down into it would.
private struct HideKeyboardButton: View {
  var body: some View {
    Button {
      UIApplication.shared.sendAction(
        #selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
    } label: {
      Label {
        Text(
          "Hide keyboard", tableName: "Navigation",
          comment: "Spoken label of the button that closes the on-screen keyboard")
      } icon: {
        Image(systemName: "keyboard.chevron.compact.down")
      }
      .labelStyle(.iconOnly)
    }
    .buttonStyle(.glass)
    .buttonBorderShape(.circle)
    .controlSize(.large)
    .padding(8)
    .background {
      GeometryReader { room in
        Color.clear.preference(key: KeyboardButtonRoomKey.self, value: room.size.width)
      }
    }
  }
}

/// The width the button that closes the keyboard takes beside the page, for what lines up with the
/// page from outside its bar, such as a task's progress.
struct KeyboardButtonRoomKey: PreferenceKey {
  static let defaultValue: CGFloat = 0

  static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) {
    value = max(value, nextValue())
  }
}

private struct KeyboardFollower: ViewModifier {
  @State private var isAway = false
  @State private var isStale = false
  @State private var isShown = false
  @State private var fillsWindow = false
  @State private var windowHeight: CGFloat = 0

  func body(content: Content) -> some View {
    content
      .environment(\.isKeyboardStale, isStale)
      .environment(\.isKeyboardShown, isShown)
      .environment(\.keyboardFillsWindow, fillsWindow)
      // With its insets, the window's size, which a keyboard doesn't change.
      .onGeometryChange(for: CGSize.self) { proxy in
        let insets = proxy.safeAreaInsets
        return CGSize(
          width: proxy.size.width + insets.leading + insets.trailing,
          height: proxy.size.height + insets.top + insets.bottom)
      } action: { window in
        windowHeight = window.height
        if isAway { isStale = true }
      }
      .onReceive(
        NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)
      ) { _ in
        isAway = true
        isShown = false
        fillsWindow = false
      }
      .onReceive(
        NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)
      ) { notification in
        isAway = false
        isShown = true
        fillsWindow = leavesTooLittle(notification)

        if isStale {
          // The keyboard's own rise: the bar leaves the bottom edge here, not as the safe area
          // changes, which it ignored until now.
          withAnimation(.spring(response: 0.28, dampingFraction: 1)) { isStale = false }
        }
      }
  }

  private func leavesTooLittle(_ shown: Notification) -> Bool {
    guard let keyboard = shown.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect
    else { return false }
    return windowHeight > 0 && windowHeight - keyboard.height < 240
  }
}

private struct IgnoresStaleKeyboard: ViewModifier {
  @Environment(\.isKeyboardStale) private var isStale

  func body(content: Content) -> some View {
    content.ignoresSafeArea(isStale ? .keyboard : [], edges: .bottom)
  }
}
