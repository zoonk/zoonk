import SwiftUI

/// A tip from the learner's recent answers, read in its row and answered there. Answering it
/// refreshes Today, which no longer carries it; the card keeps saying what the answer did until the
/// learner leaves.
struct MemoryInsightCard: View {
  @AccessibilityFocusState private var isResultFocused: Bool
  @Environment(BuddyStore.self) private var store

  let insight: MemoryInsight
  /// Held by Today, so the answer outlives the card when a layout change builds it again.
  @Binding var answered: Bool
  /// Today's, ended as its visit ends.
  let saving: VisitRequest<InsightAnswer>
  var onAnswering: () -> Void = {}

  private var failure: LocalizedStringResource? {
    guard case .failed? = saving.outcome else { return nil }
    return LocalizedStringResource(
      "We couldn't save your answer. Try again.", table: "Buddy",
      comment: "Answering an insight failed")
  }

  private var noted: String {
    String(localized: "Noted.", table: "Buddy", comment: "A tip was acknowledged")
  }

  var body: some View {
    if insight.kind == .tip { card }
  }

  @ViewBuilder
  private var card: some View {
    Group {
      if answered {
        TodaySuggestionCard(mark: .symbol("lightbulb")) {
          SuggestionResult(text: noted)
            .accessibilityFocused($isResultFocused)
        }
      } else {
        SuggestionRow(mark: .symbol("lightbulb"), title: Text(insight.message)) {
          Button {
            save()
          } label: {
            Text("Got it", tableName: "Buddy", comment: "Acknowledges a tip")
          }
          .disabled(saving.isRunning)
        }

        if let failure {
          FailureLine(message: failure)
            .typeStyle(.note)
        }
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text(
        "From your recent answers", tableName: "Buddy",
        comment: "Title of an insight from recent sessions")
    )
    .onChange(of: answered) {
      isResultFocused = answered
    }
    .announcesStatus(answered ? noted : nil)
  }

  private func save() {
    onAnswering()

    saving.run { [store, insight] in
      switch await store.answer(insight) {
      case .done: .answered
      case .failed: .failed
      case .obsolete: nil
      }
    } then: { ended in
      if case .answered = ended {
        answered = true
      }
    }
  }
}

/// How answering an insight ended.
enum InsightAnswer {
  case answered
  case failed
}
