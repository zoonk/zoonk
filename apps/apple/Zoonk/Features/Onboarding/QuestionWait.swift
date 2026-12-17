import SwiftUI

/// "Start lesson 1" in a question's bar, a control apart from Continue, so a press already under way
/// can't start it; "Answer first" keeps the question. Tailoring swaps their weight.
struct SetupLessonStart {
  let tailor: Bool
  let start: () -> Void
  let answerFirst: () -> Void
}

extension EnvironmentValues {
  @Entry var setupLessonStart: SetupLessonStart?
  /// The wait's strip over a setup question, drawn over its heading.
  @Entry var setupStrip: AnyView?
}

/// Main's `SetupStrip`: one strip for whatever setup waits for. Lesson 1 ready is its own way in;
/// a run that stopped offers to start again.
struct SetupStrip<Extra: View>: View {
  let wait: SetupWait
  let goalKind: Components.Schemas.PathGoal.KindPayload
  let run: FollowedRun
  /// It became ready while the learner was here: its mark settles in.
  var arrives = false
  /// What's being read for an exam, when the wait is on its documents.
  var noticeTitle: Text?
  var startLesson: ((GenerationWait.FirstLesson) -> Void)?
  @ViewBuilder var extra: () -> Extra

  @State private var openedAt = Date.now

  var body: some View {
    WaitPanel {
      strip
      extra()
    }
  }

  @ViewBuilder private var strip: some View {
    switch wait {
    case .lesson(let phase):
      let seconds = SetupWait.lessonOneSeconds(goalKind)
      let since = run.wait.runStartedAt ?? openedAt

      WaitStrip(label: lessonLabel(phase), seconds: seconds, since: since) {
        WaitEstimate.share(since: since, seconds: seconds, at: $0)
      }
    case .lessonReady(let lesson):
      ReadyStrip(
        title: Text(verbatim: lesson.title), facts: lesson.minutes, arrives: arrives,
        open: startLesson.map { start in { start(lesson) } })
    case .plan(let phase):
      let seconds = GenerationWait.usualSeconds(.curriculum)

      WaitStrip(
        label: phase == .notice ? noticeTitle ?? Text(Self.notice) : Text(Self.building),
        seconds: seconds, since: run.wait.runStartedAt ?? openedAt
      ) {
        run.wait.shownShare(at: $0)
      }
    case .planReady:
      ReadyStrip(title: Text(LocalizedStringResource.planReady), arrives: arrives)
    case .stopped(let failure):
      StoppedStrip(failure: failure, isActing: run.isRestarting, retry: run.retry)
    }
  }

  private func lessonLabel(_ phase: SetupWait.LessonPhase) -> Text {
    switch phase {
    case .notice: noticeTitle ?? Text(Self.notice)
    case .preparing:
      Text(
        "Getting lesson 1 ready", tableName: "Onboarding",
        comment: "The strip over a wait while the learner's first lesson is prepared")
    case .writing:
      Text(
        "Writing lesson 1", tableName: "Onboarding",
        comment: "The strip over a wait while the learner's first lesson is written")
    }
  }

  static var building: LocalizedStringResource {
    LocalizedStringResource(
      "Building your plan", table: "Onboarding", comment: "Title while a goal's plan is built")
  }

  static var notice: LocalizedStringResource {
    LocalizedStringResource(
      "Reading the exam’s official documents", table: "Onboarding",
      comment: "Title while an exam's official documents are read")
  }
}

extension SetupStrip where Extra == EmptyView {
  init(
    wait: SetupWait, goalKind: Components.Schemas.PathGoal.KindPayload, run: FollowedRun,
    arrives: Bool = false, noticeTitle: Text? = nil,
    startLesson: ((GenerationWait.FirstLesson) -> Void)? = nil
  ) {
    self.init(
      wait: wait, goalKind: goalKind, run: run, arrives: arrives, noticeTitle: noticeTitle,
      startLesson: startLesson, extra: { EmptyView() })
  }
}

/// Main's `QuestionWaitStrip`: the strip over a question, with "Try a lesson" one row under it. The
/// row keeps its place when lesson 1 becomes ready, so the question under it never moves; it's gone
/// from the next question on.
struct QuestionWaitStrip: View {
  let wait: SetupWait
  let goalKind: Components.Schemas.PathGoal.KindPayload
  let run: FollowedRun
  let offersLessons: Bool
  let onTry: () -> Void
  let startLesson: (GenerationWait.FirstLesson) -> Void

  @State private var openedReady: Bool?

  var body: some View {
    let isReady = if case .lessonReady = wait { true } else { false }
    let opened = openedReady ?? isReady

    SetupStrip(
      wait: wait, goalKind: goalKind, run: run, arrives: !opened, startLesson: startLesson
    ) {
      if offersLessons, !opened {
        TryLessonRow(open: onTry)
      }
    }
    .onAppear {
      if openedReady == nil { openedReady = isReady }
    }
    .onChange(of: isReady) { _, ready in
      if ready, openedReady == false {
        announcePolitely(String(localized: Self.lessonReady))
      }
    }
  }

  static var lessonReady: LocalizedStringResource {
    LocalizedStringResource(
      "Lesson 1 is ready", table: "Onboarding",
      comment: "Said when the learner's first lesson gets ready while they answer a question")
  }
}

/// Main's `QuestionWaitLessons`: the lessons to try in a question's place, from the strip's row.
/// Back returns to the question as it was left.
struct SetupLessonsPage: View {
  let wait: SetupWait
  let goalKind: Components.Schemas.PathGoal.KindPayload
  let run: FollowedRun
  let subject: String
  let goalID: String
  let except: WaitingGoal
  let startLesson: (GenerationWait.FirstLesson) -> Void

  @Environment(SampleLessonsStore.self) private var sampleLessons
  @State private var openedReady: Bool?

  var body: some View {
    let ready: GenerationWait.FirstLesson? =
      if case .lessonReady(let lesson) = wait { lesson } else { nil }

    ZoonkList {
      Section {
        SetupStrip(
          wait: wait, goalKind: goalKind, run: run, arrives: (openedReady ?? true) == false,
          startLesson: startLesson)
      }
      .listRowSeparator(.hidden)

      Section {
        SampleLessonRows(
          lessons: sampleLessons.lessons(except: except), tried: .wait(goalId: goalID))
      } header: {
        WaitLessonsTitle(subject: subject)
      }
    }
    .bottomBar {
      if let ready {
        Button {
          startLesson(ready)
        } label: {
          Text("Start lesson 1", tableName: "Onboarding")
        }
        .buttonStyle(.mainAction)
        .buttonSizing(.flexible)
        .keyboardShortcut(.defaultAction)
      }
    }
    .barName(Text(TryLessonWords.title))
    .onAppear {
      if openedReady == nil { openedReady = ready != nil }
    }
  }
}
