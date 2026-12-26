import SwiftUI

struct BuddyEditor: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(LearnerSummaryStore.self) private var learner

  let availableGlasses: [BuddyGlasses]
  let save: (BuddyChoice) -> Void

  @State private var choice: BuddyChoice
  @State private var name: String

  init(
    choice: BuddyChoice, availableGlasses: [BuddyGlasses], save: @escaping (BuddyChoice) -> Void
  ) {
    self.availableGlasses = availableGlasses
    self.save = save
    _choice = State(initialValue: choice)
    _name = State(initialValue: choice.name ?? "")
  }

  var body: some View {
    NavigationStack {
      ZoonkList {
        BuddyPickerSections(
          kind: $choice.kind, name: $name,
          look: learner.summary.value?.buddy ?? BuddyLook(), glasses: choice.glasses)

        // The learner's own pairs, in the collection's order; the collection shows the rest.
        if !ownedGlasses.isEmpty {
          Section {
            ForEach(ownedGlasses, id: \.self) { glasses in
              glassesRow(glasses)
            }
          } header: {
            SectionTitle(Text("Glasses", tableName: "Buddy", comment: "Opens the buddy's glasses"))
          }
        }
      }
      .onSubmit(saveChoice)
      .navigationTitle(
        Text("Your buddy", tableName: "Buddy", comment: "Title of the buddy editor")
      )
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) {
          Button(role: .cancel) {
            dismiss()
          } label: {
            Text("Cancel", tableName: "Buddy", comment: "Closes the buddy editor without saving")
          }
        }

        ToolbarItem(placement: .confirmationAction) {
          Button(role: .confirm, action: saveChoice)
            .disabled(choice.input == nil)
        }
      }
    }
  }

  private func saveChoice() {
    guard choice.input != nil else { return }
    let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
    save(
      BuddyChoice(kind: choice.kind, name: trimmed.isEmpty ? nil : trimmed, glasses: choice.glasses)
    )
    dismiss()
  }

  private var ownedGlasses: [BuddyGlasses] {
    BuddyGlasses.allCases.filter { $0 != .unrecognized && availableGlasses.contains($0) }
  }

  private func glassesRow(_ glasses: BuddyGlasses) -> some View {
    ChoiceRow(isPicked: choice.glasses == glasses) {
      choice.glasses = glasses
    } words: {
      ChoiceWords(title: glasses.name)
    }
  }
}
