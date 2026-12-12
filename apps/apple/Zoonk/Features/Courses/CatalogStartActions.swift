import SwiftUI

struct CatalogStartActions: View {
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SessionStore.self) private var session
  @Environment(SettingsStore.self) private var settings
  @Environment(GoalSwitch.self) private var goalSwitch

  let courseID: String
  let courseTitle: String
  /// The chapter a chapter page starts the plan from; nil for the whole course.
  var chapterID: String?
  /// The learner's goal that follows this course, which they continue instead of starting again.
  private var goal: LearnerGoal? {
    learner.summary.value?.goals.first { $0.opens(for: courseID) }
  }

  private var goals: [LearnerGoal] {
    learner.summary.value?.followedGoals.filter { $0.status == .active } ?? []
  }

  private var limit: GoalLimitReason? {
    guard goal == nil, !goals.isEmpty else { return nil }
    if learner.summary.value?.identity.isAnonymous == true { return .guest }
    return settings.allowance.value?.goalStartLimit == .activeGoals ? .activeGoals : nil
  }

  var planStart: PlanLine.Start?
  let tryLessonID: String?
  /// Nil shows the visitor's "Start free, no account needed."
  var note: Text?

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if goal == nil {
        if !goals.isEmpty {
          CourseGoals(goals: goals, courseTitle: courseTitle, limit: limit)
            .loads(settings.allowance, refreshable: false)
        } else if let planStart {
          PlanLine(start: planStart)
        }
      }
      ViewThatFits(in: .horizontal) {
        if !dynamicTypeSize.isAccessibilitySize {
          HStack(spacing: 8) {
            startButtons
          }
        }

        VStack(alignment: .leading, spacing: 8) {
          startButtons
        }
        .buttonSizing(.flexible)
      }
      .controlSize(.large)

      if let note {
        note
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      } else if session.authenticatedSession == nil && goals.isEmpty {
        Text(
          "Start free, no account needed.",
          tableName: "Courses",
          comment: "Note under a course's start buttons for someone who isn't signed in"
        )
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
      }
    }
  }

  @ViewBuilder
  private var startButtons: some View {
    if let goal {
      BusyButton(isBusy: goalSwitch.switchingTo != nil, icon: .forward) {
        continuePlan(goal)
      } label: {
        Text(
          "Continue your plan", tableName: "Courses",
          comment: "Takes a learner whose goal follows this course back to Today")
      }
      .layoutTarget("goal:\(goal.id)")
      .buttonStyle(.mainAction)
    } else {
      BusyButton(isBusy: false, icon: .forward) {
        router.open(.courseStart(courseId: courseID, chapterId: chapterID))
      } label: {
        if limit != nil {
          Text("Continue", tableName: "Onboarding", comment: "Saves an onboarding answer")
        } else if goals.isEmpty {
          Text("Start course", tableName: "Courses", comment: "Opens the course start screen")
        } else {
          Text(
            "Add course", tableName: "Courses", comment: "Starts another course as a separate goal")
        }
      }
      .layoutTarget("course-start:\(courseID):\(chapterID ?? "")")
      .buttonStyle(.mainAction)
    }

    if let tryLessonID {
      Button {
        router.open(.lesson(lessonId: tryLessonID, fromCatalog: true))
      } label: {
        Text(
          "Try a lesson", tableName: "Courses",
          comment: "Opens one of the course's lessons to try before starting a plan")
      }
      .layoutTarget("lesson:\(tryLessonID)")
      .buttonStyle(.outline)
    }
  }

  /// Goes where the plan is: its setup while questions are left, or Today, after making the goal the
  /// one the tabs show.
  private func continuePlan(_ goal: LearnerGoal) {
    if goal.isSettingUp {
      router.open(.goalSetup(goalId: goal.id))
    } else if learner.summary.value?.shownGoal?.id == goal.id {
      router.showRoot(of: .today)
    } else {
      goalSwitch.start(goal.id, learner: learner, router: router)
    }
  }
}

struct CourseGoals: View {
  let goals: [LearnerGoal]
  let courseTitle: String
  var limit: GoalLimitReason?
  var showHint = true

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Grid(alignment: .leading, horizontalSpacing: 8, verticalSpacing: 8) {
        ForEach(goals) { goal in
          GridRow {
            GoalMark(title: goal.displayName, flag: goal.languageFlag.flatMap(flagEmoji))
            Text(verbatim: goal.displayName)
          }
        }
        GridRow {
          Image(systemName: "plus").accessibilityHidden(true)
          Text(verbatim: courseTitle)
        }
        .fontWeight(.semibold)
      }
      Group {
        if let gate = GoalLimitGate(limit, at: .now) {
          gate.title
          gate.line
        } else if let limit {
          Text(limit.message)
        } else if showHint {
          Text(
            "Today will show this course. Select its name to switch back without losing progress.",
            tableName: "Courses", comment: "The goal menu on Today opens from the course name")
        }
      }
      .foregroundStyle(.mutedForeground)
    }
    .typeStyle(.note)
  }
}

/// Switching the goal the tabs show from a page, such as continuing a goal that follows a course:
/// the page's, above panes a resize rebuilds, so its start, what it leads to and its failure stay
/// with the page. Leaving the page ends it, success or failure: the next visit shows nothing of it.
@MainActor
@Observable
final class GoalSwitch {
  private(set) var switchingTo: LearnerGoal.ID?
  var failed = false
  @ObservationIgnored private var task: Task<Void, Never>?

  func start(_ goalID: LearnerGoal.ID, learner: LearnerSummaryStore, router: AppRouter) {
    guard switchingTo == nil else {
      return
    }

    switchingTo = goalID
    failed = false

    task = Task {
      let result = await learner.switchGoal(to: goalID)

      guard !Task.isCancelled else {
        return
      }

      switchingTo = nil

      switch result {
      case .done: router.showRoot(of: .today)
      case .failed: failed = true
      case .obsolete: break
      }
    }
  }

  func leave() {
    task?.cancel()
    task = nil
    switchingTo = nil
    failed = false
  }
}

extension View {
  /// The page's goal switch for its start actions, kept above its panes.
  func catalogGoalSwitch() -> some View {
    modifier(CatalogGoalSwitchOwner())
  }
}

private struct CatalogGoalSwitchOwner: ViewModifier {
  @State private var goalSwitch = GoalSwitch()

  func body(content: Content) -> some View {
    content
      .environment(goalSwitch)
      .alert(
        Text(
          "We couldn't switch goals. Try again.", tableName: "Courses",
          comment: "Continuing the plan of a goal that follows this course didn't go through"),
        isPresented: Bindable(goalSwitch).failed
      ) {}
      .reportsShownFailure(.change, when: goalSwitch.failed)
      .onDisappear { goalSwitch.leave() }
  }
}

struct CatalogOptionsMenu: ToolbarContent {
  let label: LocalizedStringResource
  let showFeedback: () -> Void

  var body: some ToolbarContent {
    ToolbarItem(placement: .topBarTrailing) {
      Menu {
        Button(action: showFeedback) {
          Label {
            Text(
              "Send feedback",
              tableName: "Courses",
              comment: "Opens a form for sending feedback about catalog content.")
          } icon: {
            Image(systemName: "bubble.left")
          }
        }
      } label: {
        Label {
          Text(label)
        } icon: {
          Image(systemName: "ellipsis")
        }
      }
    }
  }
}
