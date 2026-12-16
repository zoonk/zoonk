import SwiftUI

struct MemoryView: View {
  /// A fact the learner gave in About you is changed there, on its question.
  let editProfile: (ProfileQuestion) -> Void
  let openAboutYou: () -> Void

  @Environment(SettingsStore.self) private var settings
  @State private var editing: TextEditing?
  @State private var changes = MemoryChanges()

  var body: some View {
    ZoonkList {
      Section {
        PageHeader(
          LocalizedStringResource("Memory", table: "Settings", comment: "Title of the Memory page"))
      }

      if let memory = settings.memory.value {
        Section {
          SettingToggle(
            isOn: enabledBinding(memory.enabled),
            title: Text(
              "Remember things about you", tableName: "Settings",
              comment: "Switch that turns memory on or off"),
            description: Text(
              "Makes lessons and plans fit your life. When off, your notes stay here, unused.",
              tableName: "Settings",
              comment:
                "Under memory's switch: what it gives, and what turning it off does to the notes listed"
            ))
        }

        if changes.saveFailed {
          SettingsSaveError()
        }

        if memory.facts.isEmpty && memory.enabled {
          Section {
            Text(
              "Nothing yet. What you share shows up here as you study and chat.",
              tableName: "Settings", comment: "Memory page without facts while memory is on")
          }
          .foregroundStyle(.mutedForeground)
        }

        ForEach(MemoryFact.Category.allCases, id: \.self) { category in
          let facts = memory.facts.filter { $0.category == category }

          if !facts.isEmpty {
            Section {
              ForEach(facts) { fact in
                MemoryFactRow(
                  fact: fact, isUsed: memory.enabled,
                  edit: { edit(fact, memoryEnabled: memory.enabled) }
                ) {
                  changes.delete(id: fact.id, settings: settings)
                }
              }
            } header: {
              SectionTitle(category.name)
            }
          }
        }
      }
    }
    .barTitleAfterHero(
      String(localized: "Memory", table: "Settings", comment: "Title of the Memory page")
    )
    .overlay {
      SettingsLoadingState(state: settings.memory.state) {
        Task {
          await settings.memory.refresh()
        }
      }
    }
    .safeAreaBar(edge: .bottom) {
      if let removal = changes.removal {
        RemovalNotice(removal: removal, undo: { changes.undo(removal, settings: settings) }) {
          changes.dismiss(removal)
        }
        .id(removal.id)
      }
    }
    .loads(settings.memory)
    .onDisappear { changes.leave() }
    .editTextSheet($editing)
  }

  private func edit(_ fact: MemoryFact, memoryEnabled: Bool) {
    if let question = fact.profileQuestion {
      // Off, a question about the learner's life can't be saved: About you says it needs Memory.
      if memoryEnabled || !question.isBiography {
        editProfile(question)
      } else {
        openAboutYou()
      }
    } else {
      editing = TextEditing(
        title: Text(
          "Edit memory", tableName: "Settings",
          comment: "A memory is one fact Zoonk remembers about the learner."),
        description: Text(
          "Say it the way it's true for you.", tableName: "Settings",
          comment: "\"It\" is the note Zoonk keeps about the learner, edited in this dialog."),
        label: Text("What Zoonk remembers", tableName: "Settings"),
        limit: MemoryFact.statementLimit, multiline: true, value: fact.statement
      ) { [settings] statement in
        await settings.updateMemoryFact(id: fact.id, statement: statement)
      }
    }
  }

  private func enabledBinding(_ enabled: Bool) -> Binding<Bool> {
    Binding(
      get: { enabled },
      set: { next in
        changes.save(.memorySwitch) { await settings.setMemoryEnabled(next) }
      })
  }
}

private struct RemovalNotice: View {
  let removal: MemoryChanges.Removal
  let undo: () -> Void
  let dismiss: () -> Void

  @Environment(\.accessibilityVoiceOverEnabled) private var voiceOver
  @Environment(\.accessibilitySwitchControlEnabled) private var switchControl

  var body: some View {
    AccessibilityStack(spacing: 12, stackedSpacing: 4) {
      switch removal.status {
      case .changedSince:
        FailureLine(
          message: LocalizedStringResource("Couldn't undo. It changed since.", table: "Settings"),
          reports: nil)
      case .failed:
        FailureLine(
          message: LocalizedStringResource("Couldn't undo. Try again.", table: "Settings"))
      default:
        Text("Removed from memory", tableName: "Settings")
      }

      if removal.status != .changedSince {
        BusyButton(isBusy: removal.status == .undoing, action: undo) {
          Text(
            "Undo", tableName: "Settings",
            comment: "Undoes a change to what Zoonk remembers about the learner")
        }
        .buttonStyle(.outline)
        .controlSize(.small)
      }

      if voiceOver || switchControl {
        Button(role: .close, action: dismiss)
          .disabled(removal.status == .undoing)
      }
    }
    .typeStyle(.note)
    .padding(.horizontal)
    .padding(.vertical, 8)
    .panel()
    .padding()
    .keepsOffFold()
    .onAppear {
      if removal.status == nil {
        announcePolitely(String(localized: "Removed from memory", table: "Settings"))
      }
    }
    .task(id: removal.status) {
      guard removal.status != .undoing, !voiceOver, !switchControl else { return }
      try? await Task.sleep(for: .seconds(8))
      if !Task.isCancelled { dismiss() }
    }
  }
}

/// What the learner changed in Memory and how it went: the page's, so leaving it ends what's still
/// out and says nothing of it, and the next visit starts with no notice. The memory itself saves
/// and stays in `SettingsStore`.
@MainActor
@Observable
final class MemoryChanges {
  /// What a change was made with. Each keeps its own latest result, so a change to one never hides
  /// another's failure.
  enum Control: Hashable {
    case memorySwitch
    case deletion(String)
  }

  struct Removal: Equatable {
    let id: Int
    let fact: MemoryFact
    var status: MemoryUndo?
  }

  private var removals: [Removal] = []
  var removal: Removal? { removals.last }

  private var failed: Set<Control> = []
  @ObservationIgnored private var latest: [Control: Int] = [:]
  @ObservationIgnored private var lastRun = 0
  @ObservationIgnored private let tasks = ScreenTasks()

  var saveFailed: Bool { !failed.isEmpty }

  /// A change to the memory, false when it didn't save.
  func save(_ control: Control, _ write: @escaping @MainActor () async -> Bool) {
    let run = begin(control)

    tasks.run {
      let saved = await write()

      guard !Task.isCancelled else {
        return
      }

      self.end(control, run: run, saved: saved)
    }
  }

  func delete(id: String, settings: SettingsStore) {
    let control = Control.deletion(id)
    let run = begin(control)

    tasks.run {
      let result = await settings.deleteMemoryFact(id: id)

      guard !Task.isCancelled else {
        return
      }

      switch result {
      case .done(let deleted):
        self.removals.append(Removal(id: run, fact: deleted))
        self.end(control, run: run, saved: true)
      case .failed?, nil:
        self.end(control, run: run, saved: false)
      case .obsolete?:
        break
      }
    }
  }

  func dismiss(_ offer: Removal) {
    removals.removeAll { $0 == offer }
  }

  func undo(_ offer: Removal, settings: SettingsStore) {
    guard removal == offer, offer.status?.canUndo ?? true else { return }

    removals[removals.count - 1].status = .undoing

    tasks.run {
      let status = await settings.undoDeletion(of: offer.fact)
      guard !Task.isCancelled, let index = self.removals.firstIndex(where: { $0.id == offer.id })
      else { return }

      if status == .undone || status == nil {
        self.removals.remove(at: index)
      } else {
        self.removals[index].status = status
      }
    }
  }

  func leave() {
    tasks.cancel()
    failed = []
    latest = [:]
    removals = []
  }

  private func begin(_ control: Control) -> Int {
    lastRun += 1
    latest[control] = lastRun
    failed.remove(control)
    return lastRun
  }

  /// Only the control's latest change says how it went.
  private func end(_ control: Control, run: Int, saved: Bool) {
    guard latest[control] == run else {
      return
    }

    if saved {
      failed.remove(control)
    } else {
      failed.insert(control)
    }
  }
}

private struct MemoryFactRow: View {
  let fact: MemoryFact
  /// Off, the note stays but goes unused, so it's drawn muted.
  let isUsed: Bool
  let edit: () -> Void
  let delete: () -> Void

  var body: some View {
    // The list's shared row: its mark and its menu sit on the note's line, as main's do.
    RowLayout(valuePart: .declared) {
      RowSymbol(fact.source == .noticed ? "eye" : "bubble.left")
        .foregroundStyle(.mutedForeground)
    } words: {
      Text(fact.statement)
        .typeStyle(.body)
        .foregroundStyle(isUsed ? Color(.foreground) : Color(.mutedForeground))
        .layoutPart(.label, text: Text(fact.statement))
    } value: {
      Menu {
        Section {
          sourceLine
        }

        Button(action: edit) {
          Label {
            Text("Edit", tableName: "Settings", comment: "Corrects a remembered fact")
          } icon: {
            Image(systemName: "pencil")
          }
        }

        Button(role: .destructive, action: delete) {
          Label {
            Text("Delete", tableName: "Settings", comment: "Deletes a remembered fact")
          } icon: {
            Image(systemName: "trash")
          }
        }
      } label: {
        Label {
          Text("Options for “\(fact.statement)”", tableName: "Settings")
        } icon: {
          Image(systemName: "ellipsis")
            .foregroundStyle(.mutedForeground)
        }
        .labelStyle(.iconOnly)
      }
      .buttonStyle(.ghost.icon.endsRow)
      .controlSize(.small)
      .layoutPart(.end, words: false)
    }
    .swipeActions {
      Button(role: .destructive, action: delete) {
        Label {
          Text("Delete", tableName: "Settings", comment: "Deletes a remembered fact")
        } icon: {
          Image(systemName: "trash")
        }
      }
    }
  }
}

extension MemoryFactRow {
  /// Where the fact came from and its day, as in “From a chat · Oct 11”.
  fileprivate var sourceLine: Text {
    fact.source.map { source in
      Text(
        "\(source.name)\u{00A0}· \(PlanDate.momentDay(fact.createdAt))",
        tableName: "Settings",
        comment: "Where a remembered fact came from and its day, as in “From a chat · Oct 11”")
    } ?? Text(verbatim: PlanDate.momentDay(fact.createdAt))
  }
}

extension MemoryFact.Category {
  var name: Text {
    switch self {
    case .goals: Text("Goals", tableName: "Settings", comment: "Memory category: goals")
    case .background:
      Text(
        "Background", tableName: "Settings",
        comment:
          "A category of what Zoonk remembers about the learner: their studies, job, school year and the languages they speak."
      )
    case .routine: Text("Routine", tableName: "Settings", comment: "Memory category: routine")
    case .preferences:
      Text(
        "Preferences", tableName: "Settings",
        comment: "[memory-category] Memory category: the learner's likes and preferences.")
    case .learning:
      Text(
        "Learning", tableName: "Settings",
        comment:
          "[memory-category] A category of what Zoonk remembers about the learner: the way they learn best, like understanding better with a drawing."
      )
    case .context: Text("Context", tableName: "Settings", comment: "Memory category: context")
    }
  }
}

extension MemoryFact.Source {
  var name: Text {
    switch self {
    case .noticed:
      Text(
        "Noticed from your activity", tableName: "Settings")
    case .told:
      Text(
        "You told us", tableName: "Settings")
    case .call:
      Text(
        "From a call", tableName: "Settings",
        comment:
          "Where a remembered fact came from: a live practice call. Use the word the app uses for these calls, and keep it apart from “From a chat”, a typed chat with the tutor."
      )
    case .chat:
      Text("From a chat", tableName: "Settings")
    }
  }
}
