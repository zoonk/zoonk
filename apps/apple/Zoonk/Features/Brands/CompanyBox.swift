import SwiftUI

/// Main's box on a company's page: what the person wants to get done, in words, a photo, a file or
/// a link. A guest's material goes with it too.
struct CompanyBox: View {
  @Environment(OnboardingStore.self) private var onboarding

  /// Over the box, on a page that says something else first.
  var title: Text?
  @Binding var words: String
  let composer: MaterialComposer
  let example: String
  var notesFreeStart = false
  /// The words, and the material once all of it is added.
  let send: (String, [BrandRequest.File]) -> Void

  var body: some View {
    Section {
      let label = Text("I want to", tableName: "Onboarding")

      MaterialBox(
        words: $words, composer: composer,
        lead: composer.items.isEmpty ? label : nil, prompt: Text(verbatim: example), label: label,
        isReadOnly: composer.isSending, onSubmit: submit
      ) {
        BusyButton(isBusy: composer.isSending, action: submit) {
          Text("Build my plan", tableName: "Brands")
        }
        .buttonStyle(.mainAction)
        .controlSize(.large)
      }
      .layoutBlock(.card)
      .keepsOffFold()
      .listRowSeparator(.hidden)

      MaterialBoxNotes(composer: composer)
        .listRowSeparator(.hidden)
        .rowInsets(.top, 4)

      if notesFreeStart {
        Text("Start free, no account needed.", tableName: "Onboarding")
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
          .listRowSeparator(.hidden)
          .rowInsets(.top, 4)
      }
    } header: {
      if let title {
        SectionTitle(title, role: .section)
      }
    }
  }

  /// Pressed with nothing to send, it puts the caret in the words.
  private func submit() {
    let typed = words.trimmingCharacters(in: .whitespacesAndNewlines)

    guard !typed.isEmpty || composer.items.contains(where: { $0.overBound == nil }) else {
      composer.focus = .words
      return
    }

    composer.send(words: typed, onboarding: onboarding) { _ in
      send(typed, composer.items.compactMap(BrandRequest.File.init))
    }
  }
}

extension BrandRequest.File {
  fileprivate init?(_ item: BoxMaterial) {
    guard let source = item.source else { return nil }
    self.init(id: source.id, isPhoto: item.kind == .photo)
  }
}

extension MaterialComposer {
  /// The box with a sent request's files back in it, by what each is: their names stayed behind.
  convenience init(sent files: [BrandRequest.File]) {
    self.init(items: files.map { BoxMaterial(sent: $0) }, guestsAttach: true)
  }
}

extension BoxMaterial {
  init(sent file: BrandRequest.File) {
    self.init(
      sent: AttachedSource(
        id: file.id, title: String(localized: file.label), readStatus: .readable))
  }
}

extension BrandRequest.File {
  var label: LocalizedStringResource {
    isPhoto
      ? LocalizedStringResource(
        "Your photo", table: "Brands",
        comment: "The name of a line saying what we saw in the photo a person sent.")
      : LocalizedStringResource("Your file", table: "Brands")
  }
}

extension [BrandRequest.File] {
  /// By what they are: the person knows which ones they sent.
  var label: LocalizedStringResource {
    count > 1 ? LocalizedStringResource("Your files", table: "Brands") : self[0].label
  }
}
