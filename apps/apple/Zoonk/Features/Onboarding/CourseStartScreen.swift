import SwiftUI

/// Opening or leaving it creates nothing.
struct CourseStartScreen: View {
  let courseId: String
  var chapterId: String? = nil
  /// One of an exam page's jobs, phases or papers, by name.
  var job: String? = nil

  @Environment(\.locale) private var locale
  @Environment(CourseCatalogStore.self) private var catalog
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(SettingsStore.self) private var settings
  @Environment(SessionStore.self) private var session
  @State private var level: String?
  @State private var isStarting = false
  @State private var startTask: Task<Void, Never>?
  @State private var error: GoalError?
  @State private var goalID: String?

  var body: some View {
    NavigationStack {
      if let goalID {
        GoalSetupContent(goalID: goalID)
      } else {
        form
          .onboardingColumn()
          .closesTask()
          .barName(title)
      }
    }
    .loads(learner.summary, settings.allowance, refreshable: false)
    .task(id: existingGoal?.id) {
      guard !isStarting, goalID == nil, let goal = existingGoal else { return }
      if goal.isSettingUp {
        goalID = goal.id
      } else if learner.summary.value?.shownGoal?.id == goal.id {
        router.showRoot(of: .learn)
      } else if case .done = await learner.switchGoal(to: goal.id) {
        router.showRoot(of: .learn)
      }
    }
  }

  private var existingGoal: LearnerGoal? {
    let goals = learner.summary.value?.goals.filter { $0.opens(for: courseId, job: job) }
    return goals?.first { job == nil || $0.examJob == job } ?? goals?.first
  }

  /// The course opened, or the one the catalog lists in its place.
  private var openedID: String {
    catalog.course(id: courseId).value?.course.listedAsID ?? courseId
  }

  /// A start in the app's language may use another version of the course.
  private var startLanguage: CourseStartLanguage {
    catalog.course(id: openedID).value?.course.startLanguage(in: catalog.language) ?? .same
  }

  /// The course the start uses: its version in the app's language when there is one, so the
  /// learner never sees the other language's.
  private var startCourseID: String {
    if case .edition(let edition) = startLanguage { edition.id } else { openedID }
  }

  /// Another course or a version in another language has other chapters, and a plan in the app's language doesn't
  /// follow this course's.
  private var startChapterID: String? {
    openedID == courseId && startLanguage == .same ? chapterId : nil
  }

  /// A version of the course in another language names its jobs in it.
  private var startJob: String? {
    if case .edition = startLanguage { nil } else { job }
  }

  /// The course by the name its goal gets: an exam's job is part of it.
  private var courseTitle: String? {
    catalog.course(id: startCourseID).value.map {
      [$0.course.title, startJob].compactMap(\.self).joined(separator: ", ")
    }
  }

  private var title: Text {
    if let courseTitle {
      Text(
        "Start \(courseTitle)", tableName: "Onboarding",
        comment:
          "[course-heading] Names the screen that starts a course as a goal; the argument is the course"
      )
    } else {
      Text(
        "Start a course", tableName: "Onboarding",
        comment: "Names the screen that starts a course as a goal, until the course loads")
    }
  }

  private var limit: GoalLimitReason? {
    error?.limit ?? settings.allowance.value?.goalStartLimit
  }

  private var form: some View {
    let course = catalog.course(id: startCourseID)

    return ZoonkList {
      OpeningClock(availableAt: limit?.availableAt) { now in
        if limit == .guest {
          StepHeader(subject: subject, title: Text(GoalLimitReason.guest.message), description: nil)
        } else if let gate = GoalLimitGate(limit, at: now, subject: subject) {
          // Main's: the course stays the subject, the limit is the heading, and the bar holds the
          // way on, so nothing is left to choose.
          StepHeader(subject: subject, title: gate.title, description: gate.line)
            .announcesAlert(gate.said)

          if limit == .activeGoals, let goals = learner.summary.value?.activeFollowedGoals {
            Section {
              GoalSlots(
                goals: goals, waitingName: courseTitle, label: GoalSlots.newGoal)
            }
          }
        } else {
          start(course: course.value)
        }
      }
    }
    .bottomBar {
      OpeningClock(availableAt: limit?.availableAt) { now in
        if limit == .guest {
          LogInButton()
            .quietAction()
          CreateAccountButton()
        } else if let limit, GoalLimitGate(limit, at: now) != nil {
          GoalLimitActions(limit: limit)
        } else if error?.needsAccount != true {
          StepButtons(
            canContinue: startChapterID != nil || level != nil,
            onContinue: start
          )
          .environment(\.isSavingAnswer, isStarting)
        }
      }
    }
    .loads(course, refreshable: false)
    .onDisappear {
      startTask?.cancel()
    }
  }

  @ViewBuilder
  private func start(course: CourseDetail?) -> some View {
    if let chapterId = startChapterID {
      StepHeader(
        subject: course?.course.title,
        title: Text(course?.chapters.first { $0.id == chapterId }?.title ?? ""),
        description: Text(
          "Your plan starts at this chapter and follows the course from there.",
          tableName: "Onboarding", comment: "Under a chapter's title when a plan starts from it"))
    } else {
      StepHeader(
        subject: courseTitle,
        title: Text(PlayedLevel(course?.course.instrument).question),
        description: languageNote)

      ChoiceRows(
        choices: LevelChoices.all(
          testMinutes: course?.course.quickTestMinutes, locale: locale,
          played: PlayedLevel(course?.course.instrument),
          isLanguage: course?.course.targetLanguage != nil),
        picked: level
      ) { level = $0 }
    }

    if let error, error.limit?.isPlusLimit != true {
      GoalErrorSection(error: error)
    }

    if session.state.isSignedOut {
      Text(
        "Start free, no account needed.", tableName: "Onboarding",
        comment: "Under a course's level choices for a visitor"
      )
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)
      .listRowSeparator(.hidden)
    }
  }

  /// Main's: a course with no version in the app's language says the lessons will be in it.
  private var languageNote: Text? {
    guard case .learnerLanguage(let language) = startLanguage,
      let course = catalog.course(id: openedID).value?.course
    else {
      return nil
    }

    return Text(
      "This course is in \(locale.languageName(course.language)). Your lessons will be in \(locale.languageName(language)).",
      tableName: "Onboarding",
      comment:
        "Under the level question when a course's language isn't the app's. Both placeholders are language names, as they're written mid-sentence"
    )
  }

  /// The course, or the chapter the plan would start from.
  private var subject: String? {
    let course = catalog.course(id: startCourseID).value

    return startChapterID.flatMap { id in course?.chapters.first { $0.id == id }?.title }
      ?? courseTitle
  }

  private func start() {
    guard startChapterID != nil || level != nil, !isStarting else {
      return
    }

    isStarting = true
    error = nil

    startTask = Task {
      defer { isStarting = false }

      do {
        goalID = try await onboarding.startCourse(
          // A job goes by its name on the page opened, which the API finds in the other version.
          courseID: job == nil ? startCourseID : courseId, chapterID: startChapterID, job: job,
          level: level.flatMap(LevelChoices.answer), language: catalog.language)
      } catch is CancellationError {
      } catch {
        self.error = GoalError.creating(error)
      }
    }
  }
}
