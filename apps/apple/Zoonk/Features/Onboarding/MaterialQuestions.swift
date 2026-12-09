import SwiftUI

struct MaterialQuestionsView: View {
  let sources: [AttachedSource]
  /// Asked once as the screen opens: the words a learner sent with their material.
  var firstQuestion: String?

  @Environment(OnboardingStore.self) private var onboarding
  @State private var question = ""
  @State private var turns: [Turn] = []
  /// The question sent and not answered yet. It's asked once nothing it's about is still being
  /// read; leaving drops it.
  @State private var pending: String?
  @State private var askedFirst = false
  @FocusState private var isFocused: Bool

  private struct Turn: Identifiable {
    let id = UUID()
    let question: String
    let answer: Result<MaterialAnswer, Error>
  }

  /// Core's `MAX_MATERIAL_QUESTION_LENGTH`.
  private static let maxLength = 2_000

  var body: some View {
    ZoonkList {
      StepHeader(
        title: Text(
          "Ask about your material", tableName: "Onboarding",
          comment: "Title of questions about the learner's material"),
        description: Text(
          "Answers come from your pages and show where they came from.", tableName: "Onboarding",
          comment: "Under the title of questions about the learner's material"))

      ForEach(turns) { turn in
        Section {
          Text(turn.question)
            .typeWeight(.medium)

          switch turn.answer {
          case .success(let answer):
            Text(answer.answer)
              .textSelection(.enabled)

            ForEach(answer.citations, id: \.self) { citation in
              Label {
                Text(label(citation))
              } icon: {
                Image(systemName: "doc.text")
              }
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
            }
          case .failure(let error):
            MaterialFailureView(
              failure: MaterialFailure(error) { Self.message(for: $0) }, kind: .questions)
          }
        }
      }

      if let pending {
        Section {
          Text(pending)
            .typeWeight(.medium)

          HStack(spacing: 8) {
            ProgressView()
            Text(Self.reading)
          }
          .foregroundStyle(.mutedForeground)
        }
      }
    }
    .announcesStatus(isAsking ? Self.reading : turns.last.flatMap(Self.spoken))
    .task(id: pending) {
      if let pending {
        await answer(pending)
      }
    }
    .safeAreaInset(edge: .bottom) {
      HStack(alignment: .bottom, spacing: 8) {
        MultilineTextField(
          text: $question, limit: Self.maxLength,
          prompt: Text(
            "E.g., why does glycolysis net only 2 ATP?", tableName: "Onboarding",
            comment: "Placeholder of the box for a question about the learner's material"),
          label: Text(
            "Your question", tableName: "Onboarding",
            comment: "The box for a question about the learner's material"),
          onSubmit: ask
        )
        .lineLimit(1...5)
        .focused($isFocused)
        .submitLabel(.send)
        .padding(.vertical, 10)
        .padding(.leading, 10)

        BusyButton(isBusy: isAsking, action: ask) {
          Label {
            Text("Ask", tableName: "Onboarding", comment: "Sends a question about the material")
          } icon: {
            Image(systemName: "arrow.up")
          }
          .labelStyle(.iconOnly)
        }
        .buttonStyle(.mainAction.icon)
        .controlSize(.large)
        .disabled(trimmed.isEmpty)
      }
      .padding(6)
      .inputPanel(isFocused: isFocused)
      .padding()
      .keepsOffFold()
      .background(.bar)
    }
    .onAppear {
      if !askedFirst, let firstQuestion {
        askedFirst = true
        pending = String(firstQuestion.prefix(Self.maxLength))
      } else {
        isFocused = true
      }
    }
  }

  private var trimmed: String {
    question.trimmingCharacters(in: .whitespacesAndNewlines)
  }

  private var isAsking: Bool { pending != nil }

  private static var reading: String {
    String(
      localized: "Reading your material…", table: "Onboarding",
      comment: "While a question about the learner's material is answered")
  }

  /// A failed answer is a `FailureLine`, which reads itself out.
  private static func spoken(_ turn: Turn) -> String? {
    switch turn.answer {
    case .success(let answer): answer.answer
    case .failure: nil
    }
  }

  private func ask() {
    let asked = trimmed

    guard !asked.isEmpty, !isAsking else {
      return
    }

    question = ""
    pending = asked
  }

  /// Waits while the material is still being read, then asks. Material still being read when it
  /// asks makes it wait again.
  private func answer(_ asked: String) async {
    var reading = sources.filter { $0.readStatus == .reading }.map(\.id)

    while true {
      guard await settle(reading) else {
        return
      }

      do {
        let answer = try await onboarding.askMaterial(
          question: asked, sourceIDs: sources.map(\.id))
        finish(asked, .success(answer))
        return
      } catch is CancellationError {
        return
      } catch OnboardingError.materialReading {
        reading = sources.map(\.id)

        guard await beat() else {
          return
        }
      } catch {
        finish(asked, .failure(error))
        return
      }
    }
  }

  /// Until none of these is still being read; false once the screen is left.
  private func settle(_ ids: [String]) async -> Bool {
    var waiting = ids

    while !waiting.isEmpty {
      var still: [String] = []

      for id in waiting {
        do {
          if try await onboarding.readStatus(sourceID: id) == .reading {
            still.append(id)
          }
        } catch APIError.notFound {
          // Gone: nothing left to wait for, and the answer leaves it out.
        } catch {
          still.append(id)
        }
      }

      waiting = still

      if !waiting.isEmpty {
        guard await beat() else {
          return false
        }
      }
    }

    return !Task.isCancelled
  }

  /// The wait between checks; false once the screen is left.
  private func beat() async -> Bool {
    do {
      try await Task.sleep(for: .seconds(3))
      return true
    } catch {
      return false
    }
  }

  private func finish(_ asked: String, _ answer: Result<MaterialAnswer, Error>) {
    guard !Task.isCancelled else {
      return
    }

    turns.append(Turn(question: asked, answer: answer))
    pending = nil
  }

  /// Pasted text has no title, so it's named as its chip is.
  private func label(_ citation: MaterialAnswer.Citation) -> String {
    let title = citation.title.isEmpty ? AttachedSource.untitled : citation.title

    return CitationLabel.material(title: title, page: citation.page, unit: citation.unit)
  }

  private static func message(for error: Error) -> LocalizedStringResource {
    switch error as? OnboardingError {
    case .limit(let limit) where limit.tier == "plus":
      LocalizedStringResource(
        "No more questions today. More tomorrow.", table: "Onboarding",
        comment: "A subscriber asked as many material questions as allowed today")
    case .limit:
      LocalizedStringResource(
        "No more questions today. More tomorrow, or subscribe to keep going.",
        table: "Onboarding",
        comment: "A free learner asked as many material questions as allowed today")
    case .slowDown:
      LocalizedStringResource(
        "You're asking quickly. Try again in a few minutes.", table: "Onboarding",
        comment: "Material questions are asked too quickly")
    case .signUpRequired:
      LocalizedStringResource(
        "Create an account to ask about your material.", table: "Onboarding",
        comment: "Only accounts ask about material")
    default:
      LocalizedStringResource(
        "We couldn't answer that. Try again in a moment.", table: "Onboarding",
        comment: "Answering a material question failed")
    }
  }
}
