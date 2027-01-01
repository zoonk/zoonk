import SwiftUI

struct CatalogStartActions: View {
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(AppRouter.self) private var router
  @Environment(CourseCatalogStore.self) private var catalog
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SessionStore.self) private var session
  @Environment(GoalSwitch.self) private var goalSwitch
  @Environment(\.listScroll) private var scroll

  let courseID: String
  /// The chapter a chapter page starts the plan from; nil for the whole course.
  var chapterID: String?
  /// The exam this course is the page of, whose jobs each start from a button of their own when it
  /// has a few.
  var exam: ExamPage?

  /// The learner's goals that follow this course: one, or one for each of an exam's jobs they take.
  private var goals: [LearnerGoal] {
    learner.summary.value?.goals.filter { $0.opens(for: courseID) } ?? []
  }

  /// The one they continue instead of starting again.
  private var goal: LearnerGoal? { goals.first }

  /// The exam's jobs to start or continue. A plan for none of these names stands for them all.
  private var jobs: [ExamPage.Job] {
    let jobs = exam?.jobStarts ?? []
    return goals.isEmpty || jobs.contains { goal(for: $0) != nil } ? jobs : []
  }

  private func goal(for job: ExamPage.Job) -> LearnerGoal? {
    goals.first { $0.examJobID == job.id }
  }

  let tryLessonID: String?
  var planStyle: ZoonkButtonStyle = .mainAction
  /// Nil shows the visitor's "Start free, no account needed."
  var note: Text?

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if let exam, !exam.jobStarts.isEmpty {
        VStack(spacing: 8) {
          if let goal, jobs.isEmpty {
            continueButton(goal)
              .buttonSizing(.flexible)
              .controlSize(.large)
          }

          ForEach(jobs) { job in
            if let goal = goal(for: job) {
              Button {
                continuePlan(goal)
              } label: {
                ListRow(
                  job.name,
                  description: Text(
                    "Continue your plan", tableName: "Courses",
                    comment: "Takes a learner whose goal follows this course back to Learn")
                )
                .disclosureChevron()
              }
              .buttonStyle(CardRowStyle(isPicked: true))
              .disabled(goalSwitch.switchingTo != nil)
              .layoutTarget("goal:\(goal.id)")
            } else {
              StartJobRow(courseID: courseID, exam: exam, job: job)
            }
          }
        }
        .pageStart()
      } else {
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
      }

      if let note {
        note
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
          .fixedSize(horizontal: false, vertical: true)
      } else if session.state.isSignedOut {
        Text(
          "Start free, no account needed.",
          tableName: "Courses",
          comment: "Note under a course's start buttons for someone who isn't signed in"
        )
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
        .fixedSize(horizontal: false, vertical: true)
      }
    }
  }

  @ViewBuilder
  private var startButtons: some View {
    if let goal {
      continueButton(goal)
    } else {
      StartCourseButton(courseID: courseID, chapterID: chapterID, job: exam?.onlyJob?.name)
        .buttonStyle(planStyle)
        .pageStart()
    }

    if let tryLessonID, catalog.lessonStarted(id: tryLessonID).value != true {
      Button {
        scroll?.scrollTo(tryLessonID, anchor: .top)
      } label: {
        TryLessonSection.title
      }
      .layoutTarget("lesson:\(tryLessonID)")
      .buttonStyle(.outline)
    }
  }

  private func continueButton(_ goal: LearnerGoal) -> some View {
    BusyButton(isBusy: goalSwitch.switchingTo != nil, icon: .forward) {
      continuePlan(goal)
    } label: {
      Text(
        "Continue your plan", tableName: "Courses",
        comment: "Takes a learner whose goal follows this course back to Learn")
    }
    .layoutTarget("goal:\(goal.id)")
    .buttonStyle(planStyle)
  }

  /// Goes where the plan is: its setup while questions are left, or Learn, after making the goal the
  /// one the tabs show.
  private func continuePlan(_ goal: LearnerGoal) {
    if goal.isSettingUp {
      router.open(.goalSetup(goalId: goal.id))
    } else if learner.summary.value?.shownGoal?.id == goal.id {
      router.showRoot(of: .learn)
    } else {
      goalSwitch.start(goal.id, learner: learner, router: router)
    }
  }
}

/// One of an exam's jobs, phases or papers, started by its name, with its own pay and day under it
/// when they differ.
private struct StartJobRow: View {
  @Environment(AppRouter.self) private var router

  let courseID: String
  let exam: ExamPage
  let job: ExamPage.Job

  private var facts: [String] {
    [
      exam.pay == nil ? examPayWords(job.pay) : nil,
      exam.examDate == nil ? examDayWords(job.examDate, expected: job.examDateExpected) : nil,
    ].compactMap(\.self)
  }

  var body: some View {
    Button {
      router.open(.courseStart(courseId: courseID, job: job.name))
    } label: {
      ListRow(job.name, descriptionFacts: facts)
        .disclosureChevron()
    }
    .buttonStyle(CardRowStyle())
    .layoutTarget("course-start:\(courseID):\(job.name)")
  }
}

struct StartCourseButton: View {
  @Environment(AppRouter.self) private var router

  let courseID: String
  let chapterID: String?
  /// The exam's only job, phase or paper; nil when it has several, so the start asks which.
  var job: String?

  var body: some View {
    BusyButton(isBusy: false, icon: .forward) {
      router.open(.courseStart(courseId: courseID, chapterId: chapterID, job: job))
    } label: {
      Text("Start course", tableName: "Courses", comment: "Opens the course start screen")
    }
    .layoutTarget("course-start:\(courseID):\(chapterID ?? "")")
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

  func start(
    _ goalID: LearnerGoal.ID, learner: LearnerSummaryStore, router: AppRouter,
    then destination: AppLink = .tab(.learn)
  ) {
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
      case .done where learner.summary.value?.activeGoalID == goalID:
        router.open(link: destination)
      case .done, .failed: failed = true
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
  func pageGoalSwitch() -> some View {
    modifier(PageGoalSwitchOwner())
  }
}

private struct PageGoalSwitchOwner: ViewModifier {
  @State private var goalSwitch = GoalSwitch()

  func body(content: Content) -> some View {
    content
      .environment(goalSwitch)
      .alert(
        Text(
          "We couldn’t switch goals. Try again.", tableName: "Courses",
          comment: "Continuing the plan of a goal that follows this course didn't go through"),
        isPresented: Bindable(goalSwitch).failed
      ) {}
      .reportsShownFailure(.change, when: goalSwitch.failed)
      .onVisitEnd { goalSwitch.leave() }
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
