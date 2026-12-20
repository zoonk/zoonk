import SwiftUI

/// The longest answer core takes to a question about a goal.
private let clarificationAnswerLimit = 500

/// Main's `ClarificationStep`: one question about the goal, answered by picking one of its choices
/// or in the learner's own words. A question with no choices is answered in words alone; an older
/// draft with no question asks for the goal's words again.
struct ClarificationQuestion: View {
  let question: String
  let choices: [String]
  /// The answer given before, when the learner came back to change it; the goal's words for an older
  /// draft with no question.
  let initial: String
  let error: GoalError?
  let onAnswer: (String) -> Void

  /// A choice, or "" for Something else.
  @State private var picked: String?
  @State private var words: String
  @FocusState private var typing: Bool

  init(
    question: String, choices: [String], initial: String, error: GoalError?,
    onAnswer: @escaping (String) -> Void
  ) {
    self.question = question
    self.choices = choices
    self.initial = initial
    self.error = error
    self.onAnswer = onAnswer
    let isChoice = choices.contains(initial)
    _picked = State(initialValue: isChoice ? initial : (initial.isEmpty ? nil : ""))
    _words = State(initialValue: isChoice ? "" : initial)
  }

  private var answer: String {
    choices.isEmpty || picked == "" ? trimmed(words) : picked ?? ""
  }

  /// An older draft's words must change to be read again; an answer may stay as it was.
  private var canContinue: Bool {
    !answer.isEmpty && (!question.isEmpty || answer != trimmed(initial))
  }

  private var title: Text {
    question.isEmpty
      ? Text(
        "What do you want to learn?", tableName: "Onboarding",
        comment: "Title of the start page, over the goal box")
      : Text(verbatim: question)
  }

  var body: some View {
    QuestionForm {
      StepHeader(title: title)

      if choices.isEmpty {
        Section {
          field(label: title, hidesLabel: true)
        }
        .locksWhileSaving()
      } else {
        Section {
          ForEach(choices, id: \.self) { choice in
            ChoiceRow(Text(verbatim: choice), isPicked: picked == choice) {
              picked = choice
            }
          }

          ChoiceRow(
            Text(
              "Something else", tableName: "Onboarding",
              comment:
                "The last choice of a question, which opens a box for the learner's own words"
            ),
            isPicked: picked == ""
          ) {
            picked = ""
            typing = true
          }
        }
        .locksWhileSaving()

        // Under the list, so picking moves no row.
        if picked == "" {
          Section {
            field(label: ownWords, hidesLabel: false)
          }
          .locksWhileSaving()
        }
      }

      if let error {
        GoalErrorSection(error: error)
      }
    } buttons: {
      if error?.needsAccount != true {
        StepButtons(canContinue: canContinue) {
          onAnswer(answer)
        }
      }
    }
  }

  private var ownWords: Text {
    Text(
      "In your own words", tableName: "Onboarding",
      comment: "Box for the learner's own answer to a question about their goal")
  }

  private func field(label: Text, hidesLabel: Bool) -> some View {
    LabeledField(
      label: label, prompt: nil, text: $words,
      limit: question.isEmpty ? SentGoal.promptLimit : clarificationAnswerLimit,
      hideLabel: hidesLabel, focus: $typing, focusesOnAppear: true
    ) {
      if canContinue, error?.needsAccount != true {
        onAnswer(answer)
      }
    }
  }
}

/// How an answer to a draft's question ended: the draft it led to, or why it was refused, which
/// shows on the question it answered.
enum ClarificationOutcome {
  case answered(draftID: String)
  case refused(GoalError)

  var error: GoalError? {
    if case .refused(let error) = self { error } else { nil }
  }
}

extension View {
  /// Back waits while what the page sent is on its way. Hiding the system's Back also stops the
  /// edge swipe; the one in its place says Back waits.
  func holdsBack(_ holds: Bool) -> some View {
    navigationBarBackButtonHidden(holds)
      .toolbar {
        if holds {
          ToolbarItem(placement: .topBarLeading) {
            Button {
            } label: {
              Label {
                Text(
                  "Back", tableName: "Onboarding", comment: "Goes back to the previous question")
              } icon: {
                Image(systemName: "chevron.backward")
              }
            }
            .disabled(true)
          }
        }
      }
  }
}
