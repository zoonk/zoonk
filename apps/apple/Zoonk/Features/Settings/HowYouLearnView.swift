import SwiftUI

struct HowYouLearnView: View {
  @Environment(SettingsStore.self) private var store
  @State private var editing: TextEditing?
  @State private var removal = VisitRequest<Bool>()

  var body: some View {
    ZoonkList {
      Section {
        PageHeader(Self.title)
      }

      if let sayings = store.sayings.value {
        if removal.outcome == false {
          SettingsSaveError()
        }

        Section {
          ForEach(sayings, id: \.id) { saying in
            TextItemRow(text: saying.text) {
              editing = Self.editor(for: saying, store: store)
            } delete: {
              removal.run { [store] in await store.removeSaying(id: saying.id) }
            }
            .disabled(saying.id.hasPrefix("new-") || removal.isRunning)
          }

          if sayings.count < 30 {
            Button {
              editing = Self.editor(for: nil, store: store)
            } label: {
              Label {
                Text(
                  "Add", tableName: "Settings",
                  comment:
                    "Opens a field where the learner writes, in their own words, how they learn best."
                )
              } icon: {
                Image(systemName: "plus")
              }
            }
          }
        }
      }
    }
    .barTitleAfterHero(String(localized: Self.title))
    .overlay {
      SettingsLoadingState(state: store.sayings.state) {
        Task { await store.sayings.refresh() }
      }
    }
    .loads(store.sayings)
    .editTextSheet($editing)
    .onVisitEnd {
      removal.leave()
    }
  }

  static let title = LocalizedStringResource(
    "How you learn", table: "Settings",
    comment:
      "A page inside Settings with the learner's own sentences about how they learn."
  )

  private static func editor(for saying: LearnerSaying?, store: SettingsStore) -> TextEditing {
    TextEditing(
      title: saying == nil
        ? Text("How do you learn best?", tableName: "AboutYou", comment: "About you question")
        : Text(
          "Edit", tableName: "Settings",
          comment:
            "Title of the sheet where the learner rewrites one sentence about how they learn."),
      label: Text(Self.title),
      prompt: saying == nil
        ? Text(
          "Explain with football examples", tableName: "Settings",
          comment: "An example the learner could write about how they learn best.") : nil,
      limit: ProfileDraft.sayingLimit, multiline: true, value: saying?.text ?? ""
    ) { text in
      if let saying {
        return await store.editSaying(id: saying.id, text: text)
      }
      return await store.addSaying(text)
    }
  }
}
