import SwiftUI

/// Main's `SHORTCUTS`: every key Zoonk answers beyond the control in focus, with the line main's
/// list gives it. The menu bar (`ShortcutCommands`) and the list `?` opens both read it. Main's ⌘B
/// has no counterpart: SwiftUI gives the tab view's sidebar only its own button.
enum Shortcut: Hashable, Identifiable {
  case search, main, leave, shortcuts
  case next, previous, pick, audio, unsure, save, tap

  var id: Self { self }

  var line: LocalizedStringResource {
    switch self {
    case .search:
      LocalizedStringResource(
        "Search or ask", table: "Navigation", comment: "A keyboard shortcut's line in the list")
    case .main:
      LocalizedStringResource(
        "Continue, Check or Start", table: "Navigation",
        comment: "A keyboard shortcut's line in the list: Return presses the screen's main button")
    case .leave:
      LocalizedStringResource(
        "Close or leave", table: "Navigation", comment: "A keyboard shortcut's line in the list")
    case .shortcuts:
      LocalizedStringResource(
        "Show this list", table: "Navigation",
        comment: "A keyboard shortcut's line in the list of keyboard shortcuts")
    case .next:
      LocalizedStringResource(
        "Next", table: "Navigation",
        comment: "[navigation-action] Advance to the next question, screen, map, or suggestion.")
    case .previous:
      LocalizedStringResource(
        "Back", table: "Navigation", comment: "A keyboard shortcut's line in the list")
    case .pick:
      LocalizedStringResource(
        "Pick an answer", table: "Navigation", comment: "A keyboard shortcut's line in the list")
    case .audio:
      LocalizedStringResource(
        "Play or pause the audio", table: "Navigation",
        comment: "A keyboard shortcut's line in the list")
    case .unsure:
      LocalizedStringResource(
        "Mark an answer as not sure in a mock exam", table: "Navigation",
        comment: "A keyboard shortcut's line in the list")
    case .save:
      LocalizedStringResource(
        "Save a mind map", table: "Navigation", comment: "A keyboard shortcut's line in the list")
    case .tap:
      LocalizedStringResource(
        "Tap the rhythm in a music question", table: "Navigation",
        comment: "A keyboard shortcut's line in the list")
    }
  }

  /// What the keycap shows: main's cap, its ⌘, ⏎ and arrows as SF Symbols where main draws icons.
  @ViewBuilder var cap: some View {
    switch self {
    case .search:
      HStack(spacing: 1) {
        Image(systemName: "command")
        Text(verbatim: "K")
      }
    case .main: Image(systemName: "return")
    case .next: Image(systemName: "arrow.right")
    case .previous: Image(systemName: "arrow.left")
    default: Text(verbatim: spokenCap)
    }
  }

  /// The cap as main's list says it to a screen reader.
  var spokenCap: String {
    switch self {
    case .search: "⌘K"
    case .main: "⏎"
    case .leave: "Esc"
    case .shortcuts: "?"
    case .next: "→"
    case .previous: "←"
    case .pick: "1–9, 0"
    case .audio: "P"
    case .unsure: "U"
    case .save: "S"
    case .tap: "Space"
    }
  }
}

/// Main's `SHORTCUT_GROUPS`: where each key works, in the order the list shows them.
enum ShortcutGroup: CaseIterable, Identifiable {
  case anywhere, study

  var id: Self { self }

  var title: LocalizedStringResource {
    switch self {
    case .anywhere:
      LocalizedStringResource(
        "Anywhere", table: "Navigation",
        comment: "Group of keyboard shortcuts that work on every screen")
    case .study:
      LocalizedStringResource(
        "While you study", table: "Navigation",
        comment: "Group of keyboard shortcuts that work in lessons, practice and mock exams")
    }
  }

  var shortcuts: [Shortcut] {
    switch self {
    case .anywhere: [.search, .main, .leave, .shortcuts]
    case .study: [.next, .previous, .pick, .audio, .unsure, .save, .tap]
    }
  }
}

/// A study key the screen in front answers, through the menu bar's item for it.
enum ScreenShortcut: CaseIterable {
  case next, previous, audio, unsure, save

  var shortcut: Shortcut {
    switch self {
    case .next: .next
    case .previous: .previous
    case .audio: .audio
    case .unsure: .unsure
    case .save: .save
    }
  }

  var key: KeyboardShortcut {
    switch self {
    case .next: KeyboardShortcut(.rightArrow, modifiers: [])
    case .previous: KeyboardShortcut(.leftArrow, modifiers: [])
    case .audio: KeyboardShortcut("p", modifiers: [])
    case .unsure: KeyboardShortcut("u", modifiers: [])
    case .save: KeyboardShortcut("s", modifiers: [])
    }
  }
}

/// The study keys a window's screens answer, newest first, for the menu bar's items. A focused
/// value can't carry them: the menu bar never reads one from inside a full-screen task.
@MainActor @Observable
final class ScreenShortcuts {
  private var answers: [ScreenShortcut: [ShortcutAnswer]] = [:]

  func answer(_ shortcut: ScreenShortcut) -> ShortcutAnswer? {
    answers[shortcut]?.last
  }

  fileprivate func add(_ answer: ShortcutAnswer, for shortcut: ScreenShortcut) {
    remove(answer, for: shortcut)
    answers[shortcut, default: []].append(answer)
  }

  fileprivate func remove(_ answer: ShortcutAnswer, for shortcut: ScreenShortcut) {
    answers[shortcut]?.removeAll { $0 === answer }
  }
}

/// One screen's answer to a key. Its action is the screen's latest, kept out of observation so
/// drawing the screen never changes what the menu bar reads.
@MainActor @Observable
final class ShortcutAnswer {
  fileprivate(set) var isEnabled = false
  @ObservationIgnored fileprivate var action: () -> Void = {}

  func perform() {
    if isEnabled { action() }
  }
}

private struct AnswersShortcut: ViewModifier {
  @Environment(ScreenShortcuts.self) private var shortcuts: ScreenShortcuts?
  @State private var answer = ShortcutAnswer()

  let shortcut: ScreenShortcut
  let isEnabled: Bool
  let action: () -> Void

  func body(content: Content) -> some View {
    answer.action = action

    return
      content
      .onAppear { shortcuts?.add(answer, for: shortcut) }
      .onDisappear { shortcuts?.remove(answer, for: shortcut) }
      .onChange(of: isEnabled, initial: true) { answer.isEnabled = isEnabled }
  }
}

extension View {
  /// Main's `useShortcut`: what this screen does for a study key while it shows. The menu bar's
  /// item for the key does it, so the key, the item and the list can't disagree.
  func shortcut(
    _ shortcut: ScreenShortcut, isEnabled: Bool = true, perform action: @escaping () -> Void
  ) -> some View {
    modifier(AnswersShortcut(shortcut: shortcut, isEnabled: isEnabled, action: action))
  }
}
