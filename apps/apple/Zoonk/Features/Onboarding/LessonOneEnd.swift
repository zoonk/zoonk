import SwiftUI

/// Main's `LessonOneEnd`: lesson 1's story ends top-aligned, "Lesson 1 done" and the buddy's line
/// over the way to the plan. "See plan" counts "See your plan" done, so a first mission finished by
/// it plays its moment before the plan. With the questions put off, Personalize is offered once,
/// with "See plan" above it.
struct LessonOneEnd: View {
  let lead: PlanRevealLead
  let end: StoryEnd
  /// Leaves the lesson for the plan's setup, or for its questions.
  let seePlan: () -> Void
  let personalize: () -> Void

  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(TodayStore.self) private var today
  @State private var seeing = VisitRequest<Bool>()

  var body: some View {
    let setup = onboarding.onboarding(goalID: lead.goalID)
    let guide = setup.value?.guide
    let offersPersonalize = lead.questionsLater && guide?.asksAnything != false

    ZoonkList {
      StepHeader(
        title: Text(
          "Lesson 1 done", tableName: "Onboarding",
          comment: "Title at the end of the learner's first lesson"),
        says: offersPersonalize
          ? Text(
            "Tell me what you know so I can adjust the lessons ahead.", tableName: "Onboarding",
            comment: "The buddy at lesson 1's end, offering the questions the learner put off")
          : Text(
            "Let’s see what comes after your first lesson.", tableName: "Onboarding",
            comment: "The buddy at lesson 1's end, before the plan"))

      if let view = setup.value {
        Section {
          GuideSteps(steps: steps(view, offersPersonalize: offersPersonalize))
        }
        .listRowSeparator(.hidden)
      }
    }
    .taskProgressBar(end.dots)
    .bottomBar(note: seeing.outcome == false ? BarNote(SetupNote.notSaved) : nil) {
      if offersPersonalize {
        BusyButton(isBusy: seeing.isRunning) {
          see()
        } label: {
          Text(Self.seePlan)
        }
        .buttonStyle(.ghost)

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
    .environment(\.barStacksSecondary, true)
    .loads(setup, refreshable: false)
    .onDisappear { seeing.leave() }
  }

  private func steps(_ view: GoalOnboarding, offersPersonalize: Bool) -> [GuideStep] {
    let lesson = GuideStep(
      id: "lesson", state: .done, symbol: "book",
      title: Text(
        verbatim: view.firstLesson?.value1.title ?? String(localized: OnboardingCopy.lessonOne)))
    let personalize =
      offersPersonalize
      ? GuideStep.personalize(view.guide, state: .current)
      : GuideStep.personalize(view.guide, state: .done)
    let plan = GuideStep.plan(state: offersPersonalize ? .todo : .current)

    guard view.guide.firstGoal else {
      return offersPersonalize ? [personalize, lesson, plan] : [lesson, plan]
    }

    return [
      GuideStep(
        id: "goal", state: .done, symbol: "flag", title: Text(verbatim: view.goal.displayName)),
      personalize, lesson, plan,
    ]
  }

  /// "See your plan" is done on this press; the moment of a mission it finished plays over the
  /// plan it opens.
  private func see() {
    seeing.run {
      do {
        let missions = try await onboarding.markPlanRevealed(goalID: lead.goalID)
        today.show(missions)
        seePlan()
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
