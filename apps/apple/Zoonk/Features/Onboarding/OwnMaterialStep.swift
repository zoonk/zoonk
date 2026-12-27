import SwiftUI

/// Main's `OwnMaterialStep`: the learner's words name material they have and nothing came with
/// them, so they add it before anything is planned, or go on without it.
struct OwnMaterialStep: View {
  /// The visit's, so what a guest wrote or pasted is still here after they sign up.
  @Bindable var composer: MaterialComposer
  let onAdd: ([BoxMaterial]) -> Void
  let onSkip: () -> Void

  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(SettingsStore.self) private var settings

  private var asksAccount: Bool {
    MaterialBoxNotes.showsSignUp(composer, learner: learner)
  }

  var body: some View {
    // Over the page: the bar's button gives way to Continue as soon as something is picked.
    MaterialPicker(composer: composer, language: nil) { picker in
      ZoonkList {
        StepHeader(title: Text(OwnMaterialCopy.title), description: Text(OwnMaterialCopy.line))

        Section {
          VStack(alignment: .leading, spacing: 12) {
            MaterialBox(
              words: $composer.words, composer: composer,
              label: Text("Your material", tableName: "Onboarding"),
              limit: PastedMaterial.maxTextLength, returnKey: .send, picker: picker,
              attachesFromBar: true, isReadOnly: composer.isSending, onSubmit: send
            ) { EmptyView() }
            .layoutBlock(.card)
            .keepsOffFold()

            MaterialBoxNotes(composer: composer, isMaterialOnly: true, signsUpFromBar: true)
          }
          .listRowSeparator(.hidden)
          .listBlock()
        }
      }
      .bottomBar(
        note: asksAccount
          ? BarNote(
            MaterialComposer.message(for: OnboardingError.signUpRequired), tone: .status,
            reports: nil) : nil
      ) {
        Button(action: onSkip) {
          Text(
            "Not now", tableName: "Onboarding",
            comment: "Goes on without the notes, slides or book the learner's goal names")
        }
        .quietAction()
        .disabled(composer.isSending)

        mainAction(picker)
      }
    }
  }

  @ViewBuilder
  private func mainAction(_ picker: Binding<MaterialPick?>) -> some View {
    if asksAccount {
      CreateAccountMainAction()
    } else if composer.canSendMaterial
      || learner.atUploadsLimit(for: composer, allowance: settings.allowance.value)
    {
      BusyButton(isBusy: composer.isSending, action: send) {
        Text(
          "Continue", tableName: "Onboarding",
          comment: "Sends the typed goal, or material to study or ask about")
      }
      .buttonStyle(.mainAction)
      .disabled(!composer.canSendMaterial)
      .keyboardShortcut(.defaultAction)
    } else {
      MaterialPaperclip(
        composer: composer, language: nil,
        label: Text(
          "Add a file or a photo", tableName: "Onboarding",
          comment: "The goal box's paperclip: opens the ways to add a photo or a file to a goal"),
        picker: picker
      )
      .buttonStyle(.mainAction)
    }
  }

  private func send() {
    guard learner.canAttachMaterial else {
      composer.showsSignUp = true
      return
    }

    composer.sendMaterial(onboarding: onboarding) {
      onAdd(composer.items)
      composer.clear()
    }
  }
}

enum OwnMaterialCopy {
  static let title = LocalizedStringResource(
    "Add your notes, slides or book", table: "Onboarding",
    comment:
      "Title over the box where a learner adds the material their goal names, such as “get on top of my sociology notes”"
  )
  static let line = LocalizedStringResource(
    "Your plan and lessons will follow them.", table: "Onboarding",
    comment: "Under “Add your notes, slides or book”; them is that material")
}
