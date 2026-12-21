import SwiftUI

/// Main's `LessonOneEnd`: lesson 1's story ends top-aligned, "Lesson 1 done" and the buddy's line
/// over the way to the plan. With the questions put off, Personalize is offered once, with "See
/// plan" above it.
struct LessonOneEnd: View {
  let lead: PlanRevealLead
  /// Nil while the lesson's content isn't at hand.
  let lessonTitle: String?
  let end: StoryEnd
  /// "See plan" is counting the plan seen, or failed to.
  let isSeeing: Bool
  let seeFailed: Bool
  let seePlan: () -> Void
  let personalize: () -> Void

  var body: some View {
    ZoonkList {
      StepHeader(
        title: Text(
          "Lesson 1 done", tableName: "Onboarding",
          comment: "Title at the end of the learner's first lesson"),
        says: lead.questionsLater
          ? Text(
            "Tell me what you know so I can adjust the lessons ahead.", tableName: "Onboarding",
            comment: "The buddy at lesson 1's end, offering the questions the learner put off")
          : Text(
            "Let’s see what comes after your first lesson.", tableName: "Onboarding",
            comment: "The buddy at lesson 1's end, before the plan"))

      Section {
        GuideSteps(steps: steps)
      }
      .listRowSeparator(.hidden)
    }
    .taskProgressBar(end.dots)
    .bottomBar(note: seeFailed ? BarNote(SetupNote.notSaved) : nil) {
      if lead.questionsLater {
        BusyButton(isBusy: isSeeing, action: seePlan) {
          Text(Self.seePlan)
        }
        .quietAction()

        Button(action: personalize) {
          Text(OnboardingCopy.personalize)
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
        .disabled(isSeeing)
      } else {
        BusyButton(isBusy: isSeeing, action: seePlan) {
          Text(Self.seePlan)
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      }
    }
  }

  /// Main's `useLessonOneSteps`: the plan next, or Personalize while its questions wait.
  private var steps: [GuideStep] {
    [
      GuideStep(id: "goal", state: .done, symbol: "target", title: Text(verbatim: lead.goalTitle)),
      .personalize(
        questions: lead.planQuestions, testMinutes: lead.testMinutes,
        state: lead.questionsLater ? .current : .done),
      GuideStep(
        id: "lesson", state: .done, symbol: "book",
        title: Text(verbatim: lessonTitle ?? String(localized: OnboardingCopy.lessonOne))),
      .plan(state: lead.questionsLater ? .todo : .current),
    ]
  }

  static var seePlan: LocalizedStringResource {
    LocalizedStringResource(
      "See plan", table: "Player", comment: "Leaves lesson 1's end for the learner's plan")
  }
}
