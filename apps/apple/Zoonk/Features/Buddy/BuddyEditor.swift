import SwiftUI

struct BuddyEditor: View {
  @Environment(\.dismiss) private var dismiss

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
        BuddyPickerSections(kind: $choice.kind, name: $name, glasses: choice.glasses)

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

private let buddyNameMaxLength = 24

/// An empty name keeps the buddy's own name in each language.
struct BuddyPickerSections: View {
  @Binding var kind: BuddyKind
  @Binding var name: String
  var glasses: BuddyGlasses = .round

  @FocusState private var isNameFocused: Bool

  var body: some View {
    Section {
      BuddyCards(kind: $kind, glasses: glasses)
        .listRowSeparator(.hidden)
    }

    Section {
      FormField(
        title: Text(
          "Name", tableName: "Buddy", comment: "[profile-or-buddy-name] The buddy's custom name"),
        isFocused: isNameFocused
      ) {
        FittedTextInput(text: $name, limit: buddyNameMaxLength) { text, selection in
          TextField(
            text: text, selection: selection,
            prompt: Text(buddyName(kind: kind, name: nil)).fieldPrompt()
          ) {
            Text(
              "Name", tableName: "Buddy", comment: "[profile-or-buddy-name] The buddy's custom name"
            )
          }
          .textInputAutocapitalization(.sentences)
          .submitLabel(.done)
          .focused($isNameFocused)
        }
      }
    }
  }
}

/// Main's `BuddyPicker` options: a card per buddy, two to a row and four once the row is 32rem wide,
/// each the buddy drawn whole over its name and what it is, the pick on the pick's fill.
private struct BuddyCards: View {
  @Binding var kind: BuddyKind
  let glasses: BuddyGlasses

  @State private var columns = 2

  var body: some View {
    LazyVGrid(
      columns: Array(
        repeating: GridItem(.flexible(), spacing: 12, alignment: .top), count: columns),
      spacing: 12
    ) {
      ForEach(buddyKinds, id: \.self) { option in
        BuddyCard(
          kind: option, glasses: kind == option ? glasses : .round, isPicked: kind == option
        ) {
          kind = option
        }
      }
    }
    .onGeometryChange(for: Int.self) {
      $0.size.width >= 512 ? 4 : 2
    } action: {
      columns = $0
    }
  }
}

private struct BuddyCard: View {
  @Environment(LearnerSummaryStore.self) private var learner

  let kind: BuddyKind
  let glasses: BuddyGlasses
  let isPicked: Bool
  let action: () -> Void

  private var look: BuddyLook {
    var look = learner.summary.value?.buddy ?? BuddyLook()
    look.kind = kind
    look.glasses = glasses
    return look
  }

  var body: some View {
    Button(action: action) {
      VStack(spacing: 4) {
        BuddyCharacter(look: look, expression: .happy)
          .frame(height: 92)
          .accessibilityHidden(true)

        Text(buddyName(kind: kind, name: nil))
          .typeStyle(.rowTitle.weight(.semibold))
          .foregroundStyle(Color(.foreground))

        kind.tagline
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
      }
      .multilineTextAlignment(.center)
      .frame(maxWidth: .infinity)
      .padding(12)
      .padding(.top, 4)
      .overlay(alignment: .topTrailing) {
        ChoiceMark(kind: .one, isPicked: isPicked)
          .padding(12)
      }
      .answerSurface(isPicked ? .picked : .idle, cornerRadius: Radius.xl)
    }
    .buttonStyle(.plain)
    .layoutCellControl("card")
    .accessibilityAddTraits(isPicked ? .isSelected : [])
  }
}
