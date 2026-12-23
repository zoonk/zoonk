import SwiftUI

/// Main's `ChoicePicker` on phones: a fact's choices, opened from its row's chevron. A pick saves at
/// once; one that didn't save keeps the choices open.
struct ChoicesSheet<Value: Hashable>: View {
  struct Choice {
    let value: Value
    let title: Text
    var detail: Text?
    var instrument: InstrumentChoice?
  }

  let title: Text
  let choices: [Choice]
  let current: Value?
  /// False when it couldn't be saved.
  let pick: (Value) async -> Bool

  @Environment(\.dismiss) private var dismiss
  @State private var picking: Value?
  @State private var request = VisitRequest<Bool>()

  var body: some View {
    NavigationStack {
      ZoonkList {
        Section {
          ForEach(choices, id: \.value) { choice in
            BusyButton(isBusy: picking == choice.value, isRow: true) {
              apply(choice.value)
            } label: {
              ChoiceRowLabel(isPicked: choice.value == current) {
                HStack(spacing: 12) {
                  if let instrument = choice.instrument {
                    InstrumentMark(instrument: instrument)
                      .foregroundStyle(.mutedForeground)
                      .frame(minWidth: 24)
                  }

                  ChoiceWords(title: choice.title, detail: choice.detail)
                }
              }
            }
            .pickedRow(choice.value == current)
            .accessibilityAddTraits(choice.value == current ? .isSelected : [])
          }
        } footer: {
          SectionFooter {
            if request.outcome == false {
              FailureLine(
                message: LocalizedStringResource(
                  "That didn’t save. Try again.", table: "Onboarding",
                  comment: "A change couldn't be saved"))
            }
          }
        }
        .disabled(picking != nil)
      }
      .navigationTitle(title)
      .toolbarTitleDisplayMode(.inline)
      .sheetClose { dismiss() }
    }
    .presentationDetents([.medium, .large])
    .onDisappear { request.leave() }
  }

  private func apply(_ choice: Value) {
    guard choice != current else {
      dismiss()
      return
    }

    picking = choice
    request.run {
      await pick(choice)
    } then: { saved in
      picking = nil
      if saved == true { dismiss() }
    }
  }
}
