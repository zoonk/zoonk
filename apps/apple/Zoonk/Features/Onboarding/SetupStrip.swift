import SwiftUI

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
    case .held(let limit, let lesson):
      HeldStrip(
        title: lesson.map { Text(withSigns: $0.title) } ?? Text(OnboardingCopy.lessonOne),
        line: limit.heldLessonLine)
    case .lesson(let phase):
      let seconds = SetupWait.lessonOneSeconds(goalKind)
      let since = run.wait.runStartedAt ?? openedAt

      WaitStrip(label: lessonLabel(phase), seconds: seconds, since: since) {
        WaitEstimate.share(since: since, seconds: seconds, at: $0)
      }
    case .lessonReady(let lesson):
      ReadyStrip(
        title: Text(withSigns: lesson.title), facts: lesson.minutes, arrives: arrives,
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
    case .preparing: Text(LocalizedStringResource.preparingLessonOne)
    case .writing: Text(LocalizedStringResource.writingLessonOne)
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

extension LocalizedStringResource {
  static var preparingLessonOne: LocalizedStringResource {
    LocalizedStringResource(
      "Getting lesson 1 ready", table: "Onboarding",
      comment: "The strip over a wait while the learner's first lesson is prepared")
  }

  static var writingLessonOne: LocalizedStringResource {
    LocalizedStringResource(
      "Writing lesson 1", table: "Onboarding",
      comment: "The strip over a wait while the learner's first lesson is written")
  }

  static var lessonOneReady: LocalizedStringResource {
    LocalizedStringResource(
      "Lesson 1 is ready", table: "Onboarding",
      comment: "Said when the learner's first lesson gets ready while they wait")
  }
}
