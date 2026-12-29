import SwiftUI

private let maxPasskeyNameLength = 50

/// One visit to the profile's passkeys: the page keeps it in `@State`, above the rows it scrolls.
@MainActor
@Observable
final class PasskeysVisit {
  let changes = PasskeyChanges()
  @ObservationIgnored let prompt = PasskeyPrompt()
  var deleting: Passkey?
  var renaming: TextEditing?

  func rename(_ passkey: Passkey, in store: PasskeysStore) {
    renaming = TextEditing(
      title: Text("Rename passkey", tableName: "Account"),
      label: Text("Passkey name", tableName: "Account"),
      prompt: Text("Such as “MacBook” or “Phone”", tableName: "Account"),
      limit: maxPasskeyNameLength, value: passkey.name ?? ""
    ) { name in
      await store.rename(id: passkey.id, name: name)
    }
  }
}

struct PasskeysSection: View {
  @Environment(PasskeysStore.self) private var store
  @Environment(SessionStore.self) private var session
  @Environment(\.listScroll) private var scroll

  let visit: PasskeysVisit

  var body: some View {
    if let passkeys = store.passkeys.value {
      Section {
        ForEach(passkeys) { passkey in
          PasskeyRow(
            passkey: passkey, isDeleting: running == .delete(id: passkey.id),
            rename: { visit.rename(passkey, in: store) },
            delete: { visit.deleting = passkey }
          )
          .disabled(isLocked && running != .delete(id: passkey.id))
        }

        addRow(hasPasskeys: !passkeys.isEmpty)

        if let notice {
          noticeRow(notice)
        }
      } header: {
        SectionTitle(Text("Passkeys", tableName: "Account"))
      } footer: {
        SectionFooter {
          Text("Log in with your face, fingerprint or screen lock.", tableName: "Account")
        }
      }
    }
  }

  private enum Notice: Hashable {
    case failed(AccountFailure)
    case unconfirmed
  }

  private var notice: Notice? {
    visit.changes.unconfirmed == nil ? visit.changes.failure.map(Notice.failed) : .unconfirmed
  }

  private var running: PasskeyChange? {
    visit.changes.running
  }

  /// A code on its way makes the session busy too, and so does the form's own save.
  private var isLocked: Bool {
    running != nil || session.isWorking
  }

  private func addRow(hasPasskeys: Bool) -> some View {
    let isAdding = running == .add && visit.changes.unconfirmed == nil

    return Button {
      if !isAdding {
        visit.changes.start(.add, in: store, with: visit.prompt)
      }
    } label: {
      ListRow(
        LocalizedStringResource("Add a passkey", table: "Account"),
        description: hasPasskeys
          ? Text("You’ll confirm with one of your passkeys first", tableName: "Account") : nil
      )
      .disclosurePlus(isBusy: isAdding)
    }
    .foregroundStyle(.primary)
    .accessibilityBusy(isAdding)
    .disabled(isLocked && !isAdding)
    .listRowSeparator(notice == nil ? .automatic : .hidden, edges: .bottom)
    // The bottom bar would cover the notice, and with it the way back from a lost passkey.
    .onChange(of: notice) {
      if notice != nil {
        withAnimation {
          scroll?.scrollTo(Self.noticeID)
        }
      }
    }
  }

  private func noticeRow(_ notice: Notice) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      Group {
        switch notice {
        case .failed(let failure):
          FailureLine(message: AccountFailureMessage.message(for: failure), reports: failure.shown)
        case .unconfirmed:
          FailureLine(
            message: LocalizedStringResource(
              "That wasn’t confirmed with one of your passkeys.", table: "Account"),
            reports: nil)
        }
      }
      .typeStyle(.note)

      if notice == .unconfirmed {
        BusyButton(isBusy: running != nil) {
          visit.changes.emailCode(in: store, with: visit.prompt)
        } label: {
          Text("Email me a code", tableName: "Account")
        }
        .buttonStyle(.outline)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .listRowSeparator(.hidden)
    .id(Self.noticeID)
  }

  private static let noticeID = "passkeys-notice"
}

private struct PasskeyRow: View {
  let passkey: Passkey
  let isDeleting: Bool
  let rename: () -> Void
  let delete: () -> Void

  var body: some View {
    ListRow(
      Text(verbatim: passkey.displayName), description: added, stacksValue: false,
      valuePart: .declared
    ) {
      EmptyView()
    } trailing: {
      RowOptionsMenu(
        title: Text("Options for “\(passkey.displayName)”", tableName: "Account"),
        isBusy: isDeleting
      ) {
        Button(action: rename) {
          Label {
            Text("Rename", tableName: "Account")
          } icon: {
            Image(systemName: "pencil")
          }
        }

        Button(role: .destructive, action: delete) {
          deleteLabel
        }
      }
    }
    .swipeActions {
      Button(role: .destructive, action: delete) {
        deleteLabel
      }
    }
  }

  private var added: Text? {
    passkey.createdAt.map {
      Text("Added \(PlanDate.moment($0, year: .always))", tableName: "Account")
    }
  }

  private var deleteLabel: some View {
    Label {
      Text("Delete", tableName: "Account")
    } icon: {
      Image(systemName: "trash")
    }
  }
}

extension Passkey {
  fileprivate var displayName: String {
    name
      ?? String(
        localized: "unnamedPasskey", defaultValue: "Passkey", table: "Account",
        comment:
          "The name of a passkey the person hasn't named yet, in their list of passkeys.")
  }
}

extension View {
  /// What `PasskeysSection` opens over the page that holds it.
  func passkeysVisit(_ visit: PasskeysVisit, isShown: Bool) -> some View {
    modifier(PasskeysVisitModifier(visit: visit, isShown: isShown))
  }
}

private struct PasskeysVisitModifier: ViewModifier {
  @Environment(PasskeysStore.self) private var store
  @Bindable var visit: PasskeysVisit
  let isShown: Bool

  func body(content: Content) -> some View {
    @Bindable var changes = visit.changes

    content
      // Without an animation the list reloads as a passkey goes, and jumps to its top.
      .animation(
        visit.changes.hasStarted ? .default : nil, value: store.passkeys.value?.map(\.id)
      )
      .loads(isShown ? [store.passkeys] : [], refreshable: false, retriesAFailure: true)
      .presents(from: visit.prompt.presenter)
      .editTextSheet($visit.renaming)
      .presentsSheet(item: $changes.codeEntry) { entry in
        PasskeyCodeSheet(entry: entry)
          .zoonkSheet()
      }
      .confirmationDialog(
        Text("Delete “\(visit.deleting?.displayName ?? "")”?", tableName: "Account"),
        isPresented: Binding(
          get: { visit.deleting != nil }, set: { if !$0 { visit.deleting = nil } }),
        titleVisibility: .visible, presenting: visit.deleting
      ) { passkey in
        Button(role: .destructive) {
          visit.changes.start(.delete(id: passkey.id), in: store, with: visit.prompt)
        } label: {
          Text("Delete passkey", tableName: "Account")
        }
      } message: { _ in
        Text("You won’t be able to log in with it.", tableName: "Account")
      }
      .onVisitEnd { visit.changes.leave() }
  }
}

private struct PasskeyCodeSheet: View {
  @Environment(\.dismiss) private var dismiss
  @State private var listHeight: CGFloat?

  let entry: EmailCodeEntry

  var body: some View {
    NavigationStack {
      ZoonkList {
        Section {
          EmailCodeForm(entry: entry, submitLabel: Text("Verify", tableName: "Account")) {
            EmptyView()
          }
        }
      }
      .sheetListHeight($listHeight)
      .navigationTitle(Text("Check your email", tableName: "Account"))
      .toolbarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) {
          Button(role: .cancel, action: dismiss.callAsFunction) {
            Text("Cancel", tableName: "Account")
          }
        }
      }
    }
    .presentationDetents([listHeight.map { .height($0) } ?? .medium])
  }
}
