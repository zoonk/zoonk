import SwiftUI

/// Main's `LessonOneEnd`: lesson 1's story ends top-aligned, "Lesson 1 done" and the buddy's line
/// over the way to the plan. With the plan ready, "See plan" counts "See your plan" done, so a
/// first mission finished by it plays its moment before the plan. With the questions put off,
/// Personalize is offered once, with "See plan" above it.
struct LessonOneEnd: View {
  let lead: PlanRevealLead
  /// Nil while the lesson's content isn't at hand.
  let lessonTitle: String?
  let end: StoryEnd
  /// Leaves the lesson for the plan's wait, or, once it counted the plan seen, for the plan.
  let seePlan: (_ revealed: Bool) -> Void
  let personalize: () -> Void

  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(TodayStore.self) private var today
  @State private var seeing = VisitRequest<Bool>()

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
    .bottomBar(note: seeing.outcome == false ? BarNote(SetupNote.notSaved) : nil) {
      if lead.questionsLater {
        BusyButton(isBusy: seeing.isRunning) {
          see()
        } label: {
          Text(Self.seePlan)
        }
        .quietAction()

        Button(action: personalize) {
          Text(OnboardingCopy.personalize)
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
        .disabled(seeing.isRunning)
      } else {
        BusyButton(isBusy: seeing.isRunning) {
          see()
        } label: {
          Text(Self.seePlan)
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      }
    }
    .onDisappear { seeing.leave() }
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

  /// "See your plan" is done on this press; the moment of a mission it finished plays over the
  /// plan it opens. A plan still being built opens on its wait, whose own "See plan" counts it.
  private func see() {
    guard lead.planReady else {
      seePlan(false)
      return
    }

    seeing.run {
      do {
        let missions = try await onboarding.markPlanRevealed(goalID: lead.goalID)
        today.show(missions)
        seePlan(true)
        router.celebrate(missions)
        return nil
      } catch {
        return false
      }
    }
  }

  static var seePlan: LocalizedStringResource {
    LocalizedStringResource(
      "See plan", table: "Player", comment: "Leaves lesson 1's end for the learner's plan")
  }
}
