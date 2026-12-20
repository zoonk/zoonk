import SwiftUI

/// iPadOS's own list of Zoonk's keys: the menu bar, in main's groups and words. Return, Esc, the
/// number keys and Space stay with the control on screen, as everywhere on iPad; the list `?` opens
/// shows them too.
struct ShortcutCommands: Commands {
  @FocusedValue(AppRouter.self) private var router
  @FocusedValue(ScreenShortcuts.self) private var screen

  var body: some Commands {
    CommandMenu(Text(ShortcutGroup.anywhere.title)) {
      Button(Shortcut.search.line) {
        router?.select(.search)
      }
      .keyboardShortcut("k", modifiers: .command)
      // Search is a tab: a task or a sheet over it would hide it.
      .disabled(router.map { !$0.tasks.isEmpty || $0.hasSheet } ?? true)

      Button(Shortcut.shortcuts.line) {
        router?.present(.keyboardShortcuts)
      }
      .keyboardShortcut("?", modifiers: [])
      .disabled(router?.hasSheet ?? true)
    }

    CommandMenu(Text(ShortcutGroup.study.title)) {
      ForEach(ScreenShortcut.allCases, id: \.self) { shortcut in
        item(shortcut, screen?.answer(shortcut))
      }
    }
  }

  private func item(_ shortcut: ScreenShortcut, _ answer: ShortcutAnswer?) -> some View {
    Button(shortcut.shortcut.line) {
      answer?.perform()
    }
    .keyboardShortcut(shortcut.key)
    // As on main, a sheet's keys are its own: the screen under it answers none.
    .disabled(answer?.isEnabled != true || router?.hasSheet != false)
  }
}
