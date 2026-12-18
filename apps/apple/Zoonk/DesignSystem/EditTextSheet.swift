import SwiftUI

/// One text being edited in main's `EditTextDialog` sheet: what the sheet says and how it saves.
/// The screen that opens the sheet keeps it, so unfolding iPhone Duo, which draws the sheet's
/// content again, keeps what the learner typed and a save still out. `save` answers whether the
/// text saved.
@MainActor
@Observable
final class TextEditing: Identifiable {
  let title: Text
  let description: Text?
  /// The field's name, read to VoiceOver.
  let label: Text
  /// An example of what to write, while the field is empty.
  let prompt: Text?
  let limit: Int
  let multiline: Bool
  /// What the sheet opened with: Save stays off until the text differs from it.
  let value: String
  let save: @MainActor (String) async -> Bool
  var text: String
  let saving = VisitRequest<Bool>()

  init(
    title: Text, description: Text? = nil, label: Text, prompt: Text? = nil, limit: Int,
    multiline: Bool = false, value: String, save: @escaping @MainActor (String) async -> Bool
  ) {
    self.title = title
    self.description = description
    self.label = label
    self.prompt = prompt
    self.limit = limit
    self.multiline = multiline
    self.value = value
    self.save = save
    text = value
  }
}

extension View {
  /// Main's `EditTextDialog`: a sheet that edits one text, under its title and an optional line,
  /// with Cancel and Save in its bar. The field takes at most the text's limit and says how many
  /// characters are left near it. Save stays off until the text is there and differs from the one
  /// it opened with. While it saves the sheet stays busy and can't be closed; it closes once the
  /// text saved, and otherwise keeps it and says it didn't save, to try again.
  func editTextSheet(_ editing: Binding<TextEditing?>) -> some View {
    sheet(item: editing) { editing in
      EditTextSheet(editing: editing)
        .zoonkSheet()
    }
  }
}

private struct EditTextSheet: View {
  @Environment(\.dismiss) private var dismiss
  @Bindable var editing: TextEditing
  @FocusState private var isFocused: Bool
  @State private var listHeight: CGFloat?

  private var trimmed: String {
    editing.text.trimmingCharacters(in: .whitespacesAndNewlines)
  }

  private var canSave: Bool {
    !trimmed.isEmpty && trimmed != editing.value
  }

  var body: some View {
    NavigationStack {
      ZoonkList {
        Section {
          VStack(alignment: .leading, spacing: 12) {
            if let description = editing.description {
              description
                .foregroundStyle(.mutedForeground)
            }

            field
              .focused($isFocused)
              .fieldBorder(isFocused: isFocused)
              .disabled(editing.saving.isRunning)

            if editing.saving.outcome == false {
              FailureLine(
                message: LocalizedStringResource(
                  "That didn’t save. Try again.", table: "DesignSystem",
                  comment: "Under a field in a sheet: the text edited there didn't save"))
            }
          }
        }
      }
      .sheetListHeight($listHeight)
      .navigationTitle(editing.title)
      .toolbarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) {
          Button(role: .cancel) {
            dismiss()
          } label: {
            Text(
              "Cancel", tableName: "DesignSystem",
              comment: "Closes a sheet that edits a text, without saving it")
          }
          .disabled(editing.saving.isRunning)
        }

        ToolbarItem(placement: .confirmationAction) {
          BusyButton(isBusy: editing.saving.isRunning, role: .confirm, icon: .check, action: save) {
            Text("Save", tableName: "DesignSystem", comment: "Saves the text edited in a sheet")
          }
          .disabled(!canSave && !editing.saving.isRunning)
        }
      }
    }
    .interactiveDismissDisabled(editing.saving.isRunning)
    // As tall as the field under its title, so the screen it edits stays in view above it and the
    // keyboard; a field of several lines grows the sheet with it, up to its last line.
    .presentationDetents([listHeight.map { .height($0) } ?? .medium])
    .onAppear {
      isFocused = true
    }
  }

  @ViewBuilder
  private var field: some View {
    if editing.multiline {
      MultilineTextField(
        text: $editing.text, limit: editing.limit, prompt: editing.prompt, label: editing.label,
        opensWithCaretAtEnd: true, onSubmit: save
      )
      .lineLimit(3...8)
    } else {
      FittedTextInput(text: $editing.text, limit: editing.limit) { text, selection in
        LabeledTextField(text: text, selection: selection) {
          editing.label
        }
        .textInputAutocapitalization(.sentences)
        .submitLabel(.done)
        .onSubmit(save)
      }
    }
  }

  private func save() {
    guard canSave, !editing.saving.isRunning else {
      return
    }

    editing.saving.run { [editing, trimmed] in
      await editing.save(trimmed)
    } then: { saved in
      if saved == true {
        dismiss()
      }
    }
  }
}
