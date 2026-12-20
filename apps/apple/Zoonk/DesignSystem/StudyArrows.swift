import SwiftUI
import UIKit

extension View {
  /// Main's ← and → on iPad. iPadOS hands these keys to a scroll view or to focus before any
  /// SwiftUI shortcut or menu item, so the menu's items alone never see them on a screen that
  /// scrolls. These commands go first and do what the menu's would: the screen's answer in
  /// `shortcuts`.
  func takesStudyArrowsFirst(_ shortcuts: ScreenShortcuts, router: AppRouter) -> some View {
    background { StudyArrows(shortcuts: shortcuts, router: router) }
  }
}

private struct StudyArrows: UIViewRepresentable {
  let shortcuts: ScreenShortcuts
  let router: AppRouter

  func makeUIView(context: Context) -> StudyArrowsView {
    StudyArrowsView(shortcuts: shortcuts, router: router)
  }

  func updateUIView(_ view: StudyArrowsView, context: Context) {}
}

/// Puts the arrow commands on the window's root view controller, under every screen, task and
/// sheet in its responder chain. A command can't hand its key back once UIKit picks it, so only
/// the arrows the screen answers right now are there, and none while a field is being typed in, a
/// control holds focus or a sheet is over the screen: those keep their arrows, as on main.
final class StudyArrowsView: UIView {
  private static let arrows: [ScreenShortcut] = [.next, .previous]

  private let shortcuts: ScreenShortcuts
  private let router: AppRouter
  private weak var host: UIViewController?
  private var installed: [ScreenShortcut: UIKeyCommand] = [:]
  private weak var typing: UIResponder?

  init(shortcuts: ScreenShortcuts, router: AppRouter) {
    self.shortcuts = shortcuts
    self.router = router
    super.init(frame: .zero)
    isUserInteractionEnabled = false
    isHidden = true

    let center = NotificationCenter.default

    for name in [
      UITextField.textDidBeginEditingNotification, UITextView.textDidBeginEditingNotification,
    ] {
      center.addObserver(self, selector: #selector(beganTyping(_:)), name: name, object: nil)
    }

    for name in [
      UITextField.textDidEndEditingNotification, UITextView.textDidEndEditingNotification,
      UIFocusSystem.didUpdateNotification,
    ] {
      center.addObserver(self, selector: #selector(update), name: name, object: nil)
    }
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) {
    fatalError("init(coder:) has not been implemented")
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    for command in installed.values {
      host?.removeKeyCommand(command)
    }

    installed = [:]
    host = window?.rootViewController

    if let window {
      StudyArrowWindows.shortcuts.setObject(shortcuts, forKey: window)
    }

    update()
  }

  @objc private func beganTyping(_ note: Notification) {
    typing = note.object as? UIResponder
    update()
  }

  @objc private func update() {
    let answered = withObservationTracking {
      router.hasSheet ? [] : Self.arrows.filter { shortcuts.answer($0)?.isEnabled == true }
    } onChange: { [weak self] in
      Task { @MainActor in self?.update() }
    }

    let keepsArrows = isTyping || hasFocusedControl

    for shortcut in Self.arrows {
      let wanted = answered.contains(shortcut) && !keepsArrows

      if wanted, installed[shortcut] == nil {
        let command = UIKeyCommand(
          input: shortcut == .next ? UIKeyCommand.inputRightArrow : UIKeyCommand.inputLeftArrow,
          modifierFlags: [],
          action: #selector(UIWindow.performStudyArrow(_:)))
        command.wantsPriorityOverSystemBehavior = true
        installed[shortcut] = command
        host?.addKeyCommand(command)
      } else if !wanted, let command = installed.removeValue(forKey: shortcut) {
        host?.removeKeyCommand(command)
      }
    }
  }

  private var isTyping: Bool {
    guard let typing, typing.isFirstResponder else {
      return false
    }

    return (typing as? UIView)?.window === window
  }

  private var hasFocusedControl: Bool {
    window.flatMap { UIFocusSystem.focusSystem(for: $0)?.focusedItem } != nil
  }
}

@MainActor
private enum StudyArrowWindows {
  static let shortcuts = NSMapTable<UIWindow, ScreenShortcuts>.weakToWeakObjects()
}

extension UIWindow {
  @objc fileprivate func performStudyArrow(_ command: UIKeyCommand) {
    let shortcut: ScreenShortcut = command.input == UIKeyCommand.inputRightArrow ? .next : .previous
    StudyArrowWindows.shortcuts.object(forKey: self)?.answer(shortcut)?.perform()
  }
}
