import SwiftUI

/// A host's own end for a lesson it plays, as main's `endingSlots.completion`: its page takes the
/// place of the lesson's end while the lesson saves and once it's saved, with one "Done". A failed
/// save, and a lesson with nothing left to answer, keep the lesson's own end.
struct LessonEndSlot {
  let content:
    (_ completion: LessonPlayerState.Completion, _ correct: Int, _ answered: Int) -> AnyView
  let done: () -> Void
}

struct LessonCompletionView: View {
  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(TodayStore.self) private var today
  @Environment(\.lessonPlayerRoutes) private var routes
  @State private var showsSaveReport = false
  let completion: LessonPlayerState.Completion
  let correct: Int
  let answered: Int
  let soundsEnabled: Bool
  var guestEnding: LessonGuestEnding?
  /// A lesson tried in this goal's wait: it ends on the learner's own lesson 1.
  var triedGoalID: String?
  var chapterRoute: AppRoute?
  var nextLessonID: String?
  var isChapterLoading = false
  /// A spread shows the lesson's map under what was done; one column keeps it in the menu.
  var lesson: PlayableLesson?
  var ending: LessonEndSlot?
  /// "Not now" on the offer to check the level; false when it didn't save.
  var dismissPlacementOffer: () async -> Bool = { false }
  let finish: () -> Void
  let close: () -> Void

  /// Held above the split, which a resize draws again: true once "Not now" saved, false when it
  /// failed.
  @State private var offerDismissal = VisitRequest<Bool>()
  /// "See plan" counting the plan seen.
  @State private var seeing = VisitRequest<PlanSeen>()

  private enum PlanSeen {
    case seen(OnboardingMissions?)
    case notSaved
  }

  private var seeFailed: Bool {
    if case .notSaved = seeing.outcome { true } else { false }
  }

  var body: some View {
    end
      .feedbackSheet(
        isPresented: $showsSaveReport,
        context: FeedbackContext(screen: "lesson-end", reportType: .saveFailure), isReport: true
      )
      .onDisappear {
        offerDismissal.leave()
      }
      .onVisitEnd {
        seeing.leave()
      }
  }

  @ViewBuilder
  private var end: some View {
    if let ending, completion.status == .saving {
      ending.content(completion, correct, answered)
        .bottomBar { endingDone(ending).disabled(true) }
    } else if let ending, completion.status == .saved {
      // The host's own page, then what the lesson earned, one screen each.
      ResultStory(
        earned: StoryBeat.earned(
          from: completion.summary?.day,
          chapter: completion.summary?.finishedChapter.map { ($0.chapterId, $0.title) },
          id: "lesson:\(lesson?.id ?? "")"),
        soundsOverride: soundsEnabled
      ) { page in
        ending.content(completion, correct, answered)
          .bottomBar {
            if let next = page.next {
              ResultContinueButton(action: next)
            } else {
              endingDone(ending)
            }
          }
          .taskProgressBar(page.dots)
      } wayOn: {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Done", table: "Player", comment: "[button] Leaves the lesson after finishing it."),
          action: ending.done)
      }
    } else if completion.status == .saved, let summary = completion.summary {
      if let moment = summary.block, planReveal == nil, guestEnding == nil, triedGoalID == nil {
        if summary.placementOffer == nil, router.tasks.dropLast().last == .session {
          // The page the save showed stays until the session beneath takes the story over.
          lessonEnd.task { handOff(moment, beats: beats(summary)) }
        } else {
          sessionStory(summary, moment: moment)
        }
      } else {
        story(summary)
      }
    } else {
      lessonEnd
    }
  }

  private func endingDone(_ ending: LessonEndSlot) -> some View {
    Button(action: ending.done) {
      Text("Done", tableName: "Player", comment: "[button] Leaves the lesson after finishing it.")
    }
    .buttonStyle(.mainAction)
    .keyboardShortcut(.defaultAction)
  }

  private func sessionStory(_ summary: LessonCompletionSummary, moment: BlockMoment) -> some View {
    SessionStory(
      story: ToldStory(moment, beats: beats(summary), soundsEnabled: soundsEnabled),
      testedOut: completion.testedOut,
      offer: summary.placementOffer.map { _ in { AnyView(levelCheckOffer) } },
      onLeave: router.dismissTask)
  }

  private func handOff(_ moment: BlockMoment, beats: [StoryBeat]) {
    var instant = Transaction()
    instant.disablesAnimations = true

    withTransaction(instant) {
      router.playback.tell(ToldStory(moment, beats: beats, soundsEnabled: soundsEnabled))
      router.dismissTask()
    }
  }

  /// A saved lesson tells its story; what it leads to (a test, a level check, the plan, a guest's
  /// account) is its last page, and without any the last screen holds the way on.
  private func story(_ summary: LessonCompletionSummary) -> some View {
    Story(
      beats: beats(summary), testedOut: completion.testedOut, live: true,
      soundsOverride: soundsEnabled,
      end: hasLeads || planReveal != nil
        ? { end in
          if let planReveal, completion.summary?.placementOffer == nil {
            AnyView(
              LessonOneEnd(
                lead: planReveal, lessonTitle: lesson?.title, end: end,
                isSeeing: seeing.isRunning, seeFailed: seeFailed,
                seePlan: { see(planReveal) },
                personalize: {
                  router.dismissTask()
                  router.open(.goalSetup(goalId: planReveal.goalID, tailor: true))
                }))
          } else {
            AnyView(leads(end))
          }
        } : nil,
      lastActions: hasLeads || planReveal != nil ? nil : { AnyView(actionBar) })
  }

  private func beats(_ summary: LessonCompletionSummary) -> [StoryBeat] {
    if let story = summary.story {
      return story.shownBeats.telling(summary.day?.onboardingMissions)
    }

    let id = summary.block?.blockId ?? lesson?.id ?? "lesson"
    let done = StoryBeat.Done(
      id: "done:\(id)", brainPower: summary.brainPower, correct: correct, total: answered,
      netScore: nil, taskKind: .learn)

    return [.done(done)]
      + StoryBeat.earned(
        from: summary.day, chapter: summary.finishedChapter.map { ($0.chapterId, $0.title) },
        id: id)
  }

  /// Lesson 1's end is a page of its own (`LessonOneEnd`), after the story.
  private var hasLeads: Bool {
    (completion.summary?.placementOffer != nil && offerDismissal.outcome != true)
      || guestEnding?.fit != nil || triedGoalID != nil
  }

  /// The page after the story when the lesson leads somewhere: its offers over the way on.
  private func leads(_ end: StoryEnd) -> some View {
    page {
      levelCheckOffer
      guestEndingView
      triedWaitView
    }
    .taskProgressBar(end.dots)
    .bottomBar(note: seeFailed ? BarNote(SetupNote.notSaved) : nil) {
      // As on main, "See plan" is the bar's one action.
      if planReveal == nil, let back = end.back {
        StepBackButton(
          label: Text("Back", tableName: "Session", comment: "Goes to the story's previous screen"),
          action: back)
      }

      actionBar
    }
  }

  @ViewBuilder
  private var completionLinks: some View {
    if let nextLessonID, let chapterRoute {
      PracticeSecondaryButton(title: chapterBackTitle(chapterRoute), icon: nil) {
        router.open(chapterRoute)
      }

      PracticeMainButton(
        title: LocalizedStringResource(
          "Next lesson", table: "Player", comment: "Opens the next lesson in the chapter")
      ) {
        router.dismissTask()
        router.open(.lesson(lessonId: nextLessonID))
      }
    } else {
      PracticeMainButton(
        title: LocalizedStringResource("Continue", table: "Player"),
        isBusy: isChapterLoading,
        action: close)
    }
  }

  private func chapterBackTitle(_ route: AppRoute) -> LocalizedStringResource {
    if case .languageUnit = route {
      return LocalizedStringResource(
        "Back to unit", table: "Player",
        comment: "Returns to the unit from a completed language lesson")
    }

    return LocalizedStringResource(
      "Back to chapter", table: "Player",
      comment: "Returns to the chapter from a completed lesson")
  }

  private var lessonEnd: some View {
    PaneSplit {
      page {
        moment

        if let lesson, let summary = lesson.summary {
          LessonMapSection(title: lesson.title, summary: summary)
        }
      }
    } secondary: {
      page {
        levelCheckOffer
        guestEndingView
        triedWaitView
      }
      .bottomBar { actionBar }
    } single: {
      page {
        moment
        levelCheckOffer
        guestEndingView
        triedWaitView
      }
      .bottomBar { actionBar }
    }
  }

  private func page<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 24) {
        content()
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .listRowEdges()
      .scenePadding(.vertical)
    }
    .readableColumn(680)
  }

  @ViewBuilder
  private var moment: some View {
    if completion.status == .ready {
      finishReady
    } else {
      title
        .typeStyle(.heroTitle)
        .accessibilityAddTraits(.isHeader)
    }

    switch completion.status {
    case .ready:
      EmptyView()
    case .saving:
      ProgressView()
    case .failed:
      SaveFailureNotice(
        failures: completion.saveFailures,
        onReport: { showsSaveReport = true })
    case .saved:
      EmptyView()
    }
  }

  /// Only a saved lesson says it's complete: until then the server can still send the learner back
  /// to a question.
  @ViewBuilder
  private var title: some View {
    switch completion.status {
    case .saving:
      Text(
        "Saving your progress…", tableName: "Player",
        comment: "In place of a lesson's end title until the lesson is saved"
      )
      .foregroundStyle(.mutedForeground)
      .shimmering()
    case .failed:
      Text(
        "Your lesson isn’t saved yet", tableName: "Player",
        comment: "Title at a lesson's end when saving it failed")
    case .ready, .saved:
      if completion.testedOut {
        Text(
          "You already knew this", tableName: "Player")
      } else {
        Text("Lesson complete", tableName: "Player")
      }
    }
  }

  /// Saved answers can reopen a lesson at its end, but finishing may start memory work, so it waits
  /// for the learner's tap.
  private var finishReady: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(
        "Nothing left to answer", tableName: "Player"
      )
      .typeStyle(.section)
      .accessibilityAddTraits(.isHeader)

      Text(
        "Finish to see how it went.", tableName: "Player"
      )
      .foregroundStyle(.mutedForeground)
    }
  }

  @ViewBuilder
  private var levelCheckOffer: some View {
    if completion.status == .saved, let offer = completion.summary?.placementOffer,
      offerDismissal.outcome != true
    {
      LevelCheckOfferCard(
        offer: offer, isDismissing: offerDismissal.isRunning,
        dismissFailed: offerDismissal.outcome == false
      ) {
        router.dismissTask()
        router.open(
          offer.kind == .quick
            ? .placementTest(goalId: offer.goalId)
            : .levelTest(goalId: offer.goalId, testOutFirst: true))
      } onDismiss: {
        offerDismissal.run { await dismissPlacementOffer() }
      }
    }
  }

  private var planReveal: PlanRevealLead? {
    completion.status == .saved ? completion.summary?.planReveal : nil
  }

  /// "See plan": with the plan ready it counts "See your plan" done, so a mission it finished plays
  /// its moment over the plan; while the plan is built it leads to its wait, whose own "See plan"
  /// counts it.
  private func see(_ lead: PlanRevealLead) {
    guard lead.planReady else {
      seePlan(lead)
      return
    }

    seeing.run {
      do {
        let missions = try await onboarding.markPlanRevealed(goalID: lead.goalID)
        today.show(missions)
        return .seen(missions)
      } catch {
        return .notSaved
      }
    } then: { outcome in
      guard case .seen(let missions) = outcome else { return }
      seePlan(lead, revealed: true)
      router.celebrate(missions)
    }
  }

  /// The plan's setup takes it from here: its wait while the plan is built, daily time when it's
  /// unanswered, then the reveal. The setup the lesson was opened from is gone back to. `revealed`:
  /// the press counted the plan seen, so the setup shows the plan, not its wait.
  private func seePlan(_ lead: PlanRevealLead, revealed: Bool = false) {
    let fromSetup =
      if case .lesson(_, _, _, _, _, _, _, _, let goalID)? = router.tasks.last {
        goalID == lead.goalID
      } else {
        false
      }

    if revealed {
      router.planReveal = lead.goalID
    }

    router.dismissTask()

    // A setup can host another goal than its route names, as a language goal turned exam does.
    let hostsSetup =
      switch router.tasks.last {
      case .goalSetup(let goalID, _)?: goalID == lead.goalID || fromSetup
      case .startGoal?, .courseStart?: fromSetup
      default: false
      }

    if !hostsSetup {
      router.open(.goalSetup(goalId: lead.goalID))
    }
  }

  @ViewBuilder
  private var guestEndingView: some View {
    if completion.status == .saved, let fit = guestEnding?.fit {
      LessonGuestEndingView(fit: fit)
    }
  }

  @ViewBuilder
  private var triedWaitView: some View {
    if completion.status == .saved, let triedGoalID {
      TriedInWaitLead(goalID: triedGoalID)
    }
  }

  @ViewBuilder
  private var actionBar: some View {
    // As on main, a guest's ending leads with Build my plan, and the close button leaves.
    if let triedGoalID, completion.status == .saved {
      TriedInWaitAction(goalID: triedGoalID)
    } else if let guestEnding, completion.status == .saved {
      guestActions(guestEnding)
    } else if guestEnding == nil || completion.status == .ready || completion.status == .failed {
      // The story's last screen draws these in its own row: each fills it, as every main action does.
      Group {
        switch completion.status {
        case .ready:
          Button(action: finish) {
            Text(
              "Finish", tableName: "Player",
              comment: "[finish-button] Saves a lesson answered in an earlier sitting"
            )
          }
          .practiceMainAction()
        case .failed:
          Button(action: finish) {
            Text("Try again", tableName: "Player")
          }
          .practiceMainAction()
        case .saved where planReveal != nil:
          BusyButton(isBusy: seeing.isRunning) {
            if let planReveal {
              see(planReveal)
            }
          } label: {
            Text(
              "See plan", tableName: "Player"
            )
          }
          .practiceMainAction()
        case .saving:
          Button {
          } label: {
            Text("Continue", tableName: "Player")
          }
          .disabled(true)
          .practiceMainAction()
        case .saved:
          completionLinks
        }
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }

  /// A guest's way on: saving, then the main action last.
  @ViewBuilder
  private func guestActions(_ ending: LessonGuestEnding) -> some View {
    if ending.isTried {
      Button {
        router.dismissTask()
        router.open(.startGoal())
      } label: {
        Text(
          "Learn something else", tableName: "Player",
          comment: "At the end of a lesson tried where a goal is typed: back to type a goal")
      }
      .quietAction()
    } else {
      Button {
        router.present(.signInAfterLesson)
      } label: {
        Text(
          "Create a free account", tableName: "Player")
      }
      .quietAction()
    }

    Button {
      if let course = ending.fit?.course {
        routes.startCourse(course.id, course.startChapterId)
      } else {
        routes.startGoal(ending.fit?.course?.title ?? ending.lessonTitle)
      }
    } label: {
      Text("Build my plan", tableName: "Player")
    }
    .buttonStyle(.mainAction)
    .keyboardShortcut(.defaultAction)
  }

}

/// Main's `MomentReadouts` at a lesson's end: how many answers were right and the Brain Power it
/// earned, side by side, then what it counted under them.
struct LessonReadouts: View {
  @Environment(\.self) private var environment

  let correct: Int
  let answered: Int
  let brainPower: Int
  var studied: String?

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      if answered > 0 || brainPower > 0 {
        FlowLayout(spacing: 32, alignment: .firstTextBaseline) {
          if answered > 0 {
            Text(score)
              .typeStyle(.rowTitle)
              .foregroundStyle(.mutedForeground)
          }

          if brainPower > 0 {
            EarnedBrainPower(points: brainPower)
          }
        }
      }

      if let studied {
        Text(studied)
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
      }
    }
  }

  /// The number in the readout's face, the words around it in the line's.
  private var score: AttributedString {
    var score = AttributedString(
      localized: "**\(correct)** of \(answered) right", table: "Player",
      locale: .appLanguage,
      comment:
        "At a lesson's end: the answers the learner got right out of those answered. Keep the ** around the first number: it shows large."
    )

    for run in score.runs where run.inlinePresentationIntent?.contains(.stronglyEmphasized) == true
    {
      score[run.range].font = TypeStyle.readout.font(in: environment)
      score[run.range].foregroundColor = Color(.foreground)
      score[run.range].inlinePresentationIntent = nil
    }

    return score
  }
}

/// Never a dead end. As a screen it is main's `lesson-access-screen`: the reason as the title, at
/// most one line, and the one way on in the bottom bar (a free learner's is "Subscribe", and the
/// close button leaves). `isNotice` is main's `LessonNotWrittenNotice`: a lesson whose writing was
/// refused says so under its description, start-aligned with a small button.
struct LessonUnavailableView: View {
  let refusal: LessonRunRefusal
  var isNotice = false
  let retry: () -> Void

  var body: some View {
    LimitClock(limit: refusal.limit) { now in
      LessonUnavailableBody(refusal: refusal, isNotice: isNotice, now: now, retry: retry)
    }
  }

  var said: String {
    LessonUnavailableBody(refusal: refusal, isNotice: isNotice, now: .now, retry: retry).said
  }
}

/// Once a free learner's next lesson has opened, "Start" asks again where "Subscribe" was.
private struct LessonUnavailableBody: View {
  @Environment(\.lessonPlayerRoutes) private var routes
  @Environment(AppRouter.self) private var router
  @Environment(\.dismiss) private var dismiss

  let refusal: LessonRunRefusal
  let isNotice: Bool
  let now: Date
  let retry: () -> Void

  private var isReady: Bool {
    refusal.limit?.isOpen(at: now) == true
  }

  var body: some View {
    if isNotice {
      // Once a dated limit opens, the words that go keep their room.
      HeldSlot(gated: refusal.limit?.isOpen(at: now) == false) {
        VStack(alignment: .leading, spacing: 8) {
          GateWords(title: Text(title), line: noticeLine.map(Text.init))

          action
            .buttonStyle(.outline)
            .controlSize(.small)
        }
      }
    } else if case .limitReached(tier: .free, let period) = refusal {
      freeLessonsGate(period)
    } else {
      GateScreen(title: Text(title), symbol: symbol, held: refusal.limit?.isOpen(at: now) == false)
      {
        if let line = screenLine {
          Text(line)
        }
      }
      .bottomBar {
        VStack(spacing: 8) {
          action.buttonStyle(.mainAction)
          if case .limitReached(tier: .guest, _) = refusal, !isReady {
            Button {
              routes.signIn()
            } label: {
              Text("Log in", tableName: "Player")
            }
            .buttonStyle(.ghost)
            .controlSize(.small)
          }
        }
      }
      .task(id: refusal) {
        // Main's `LessonSlowDown`: the lesson opens on its own once the break is over.
        if case .slowDown(let until) = refusal,
          (try? await Task.sleep(for: .seconds(max(until.timeIntervalSinceNow, 0)))) != nil
        {
          retry()
        }
      }
    }
  }

  /// Main's free lessons' gate: the buddy asleep over what ran out, the lessons left as cells with
  /// the day more come back, and the bar's two ways on. Once the next lesson is back the buddy wakes
  /// and the cells go, since none of them says what's open now.
  private func freeLessonsGate(_ period: LessonRunRefusal.Period) -> some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 24) {
        VStack(alignment: .leading, spacing: 0) {
          TitleBuddy(expression: isReady ? nil : .sleepy)

          Text(title)
            .typeStyle(.pageTitle)
            .fixedSize(horizontal: false, vertical: true)
            .accessibilityAddTraits(.isHeader)
        }

        if case .last30Days(_, let total?) = period, !isReady {
          LessonAllowance(allowance: Allowance(left: 0, total: total), limit: refusal.limit)
        }
      }
      .taskColumn(alignment: .leading)
    }
    .bottomBar {
      Button {
        router.open(.mistakes)
      } label: {
        Text(
          LocalizedStringResource(
            "practiceMistakesAction", defaultValue: "Practice mistakes", table: "Practice",
            comment: "Opens practice on the mistakes that are ready to fix."))
      }
      .buttonStyle(.outline)

      action
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
    }
  }

  var said: String {
    let line = isNotice ? noticeLine.map { String(localized: $0) } : screenLine
    return ([String(localized: title)] + [line].compactMap(\.self)).joinedSentences()
  }

  @ViewBuilder
  private var action: some View {
    switch refusal {
    case .limitReached where isReady:
      Button(action: retry) {
        Text(
          "Start", tableName: "Player",
          comment: "[start-button] Starts the lesson once it is ready.")
      }
    case .failed:
      Button(action: retry) {
        Text("Try again", tableName: "Player")
      }
    case .slowDown:
      if isNotice {
        Button(action: retry) {
          Text("Try again", tableName: "Player")
        }
      }
    case .limitReached(tier: .free, _):
      SubscribeButton()
    case .limitReached(tier: .guest, _):
      Button {
        routes.signIn()
      } label: {
        Text(
          "Create a free account", tableName: "Player")
      }
    case .limitReached(tier: .plus, _), .notFound:
      if !isNotice {
        Button {
          dismiss()
        } label: {
          Text("Back", tableName: "Player")
        }
      }
    }
  }

  private var title: LocalizedStringResource {
    switch refusal {
    case .failed:
      LocalizedStringResource(
        "We couldn’t open this lesson", table: "Player")
    case .slowDown:
      LocalizedStringResource(
        "Take a short break", table: "Player")
    case .notFound:
      LocalizedStringResource(
        "This lesson isn’t available", table: "Player")
    case .limitReached:
      refusal.limit?.words(.lessons, now: now).title
        ?? LocalizedStringResource(
          "We couldn’t open this lesson", table: "Player")
    }
  }

  /// In place, a limit's line says only when lessons come back.
  private var noticeLine: LocalizedStringResource? {
    refusal.limit?.words(.lessons, now: now).line
  }

  private var screenLine: String? {
    switch refusal {
    case .failed, .notFound:
      return nil
    case .slowDown(let until):
      let left = max(Int(until.timeIntervalSince(now).rounded(.up)), 0)
      return String(
        localized:
          "You opened a lot of lessons quickly. This one opens on its own in \(progressLearningTime(left)).",
        table: "Player", comment: "How long until the next lesson opens; the argument is a duration"
      )
    case .limitReached where isReady:
      return nil
    case .limitReached(.guest, _):
      return String(
        localized: "Everything you learned comes with you.", table: "Player")
    case .limitReached(.free, _):
      return noticeLine.map { String(localized: $0) }
    case .limitReached:
      let stillFree = String(
        localized: "You can still review and practice your mistakes.", table: "Player")
      return ([stillFree] + [noticeLine.map { String(localized: $0) }].compactMap(\.self))
        .joinedSentences()
    }
  }

  private var symbol: String {
    switch refusal {
    case .failed, .notFound: "exclamationmark.circle"
    case .slowDown, .limitReached(.plus, _): "hourglass"
    case .limitReached(.free, _): "sparkles"
    case .limitReached(.guest, _): "person.crop.circle.badge.plus"
    }
  }
}

/// Main's ending of a lesson tried in a goal's wait: the goal's chip over the learner's own lesson
/// 1, ready with "Start" or still being written with "Continue". It changes in place when lesson 1
/// gets ready meanwhile, and the other course isn't offered.
private struct TriedInWaitLead: View {
  let goalID: String

  @Environment(OnboardingStore.self) private var onboarding
  @State private var openedAt = Date.now
  @State private var round = 0
  @State private var stoppedRound: Int?

  var body: some View {
    let setup = onboarding.onboarding(goalID: goalID)
    let lesson = setup.value?.firstLesson.map { GenerationWait.FirstLesson($0.value1) }
    let waits = setup.value != nil && lesson.map { FirstLessonStatus($0) == .writing } ?? true

    VStack(alignment: .leading, spacing: 12) {
      if let view = setup.value {
        Chip(Text(verbatim: view.goal.displayName))

        WaitPanel {
          if let lesson, FirstLessonStatus(lesson) == .ready {
            ReadyStrip(title: Text(verbatim: lesson.title), facts: lesson.minutes, arrives: true)
          } else if stoppedRound == round {
            StoppedStrip(failure: .connection) { round += 1 }
          } else {
            let seconds = SetupWait.lessonOneSeconds(view.goal.kind)

            WaitStrip(label: label(lesson), seconds: seconds, since: openedAt) {
              WaitEstimate.share(since: openedAt, seconds: seconds, at: $0)
            }
          }
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .loads(setup, refreshable: false)
    // The goal names lesson 1: it's read until that lesson is ready, as setup's own wait does.
    .task(id: waits && stoppedRound != round ? round : nil) {
      guard waits, stoppedRound != round else { return }
      let polled = round

      let followed = await onboarding.followFirstLesson(goalID: goalID) {
        $0?.firstLesson.map { $0.value1.status != .writing } ?? false
      }

      if !followed, !Task.isCancelled {
        stoppedRound = polled
      }
    }
  }

  private func label(_ lesson: GenerationWait.FirstLesson?) -> Text {
    lesson == nil
      ? Text(
        "Getting lesson 1 ready", tableName: "Onboarding",
        comment: "The strip over a wait while the learner's first lesson is prepared")
      : Text(
        "Writing lesson 1", tableName: "Onboarding",
        comment: "The strip over a wait while the learner's first lesson is written")
  }
}

/// "Start" once the learner's own lesson 1 is ready, "Continue" until then, which like ✕ goes back
/// where the lesson was opened. A Start that comes in by itself takes no press made before it showed.
private struct TriedInWaitAction: View {
  let goalID: String

  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding
  @State private var readyAt: Date?

  var body: some View {
    let view = onboarding.onboarding(goalID: goalID).value
    let lesson = view?.firstLesson?.value1
    let needsSetup = view?.required.isEmpty == false
    let ready = lesson?.status == .ready && !needsSetup ? lesson : nil

    Group {
      if let ready {
        Button {
          if let readyAt, Date.now.timeIntervalSince(readyAt) < 0.4 { return }
          router.dismissTask()
          router.open(.lesson(lessonId: ready.id, goalId: goalID))
        } label: {
          Text(
            "Start", tableName: "Player", comment: "[start-button] Opens the learner's own lesson 1"
          )
        }
      } else {
        Button {
          router.dismissTask()
          if needsSetup { router.open(.goalSetup(goalId: goalID)) }
        } label: {
          Text("Continue", tableName: "Player")
        }
      }
    }
    .buttonStyle(.mainAction)
    .keyboardShortcut(.defaultAction)
    .onChange(of: ready != nil) { _, isReady in
      readyAt = isReady ? .now : nil
    }
  }
}

struct LessonGuestEnding: Hashable {
  let lessonTitle: String
  let fit: LessonFit?
  /// Tried where a goal is typed: "Learn something else" leads back there.
  var isTried = false
}

private struct LessonGuestEndingView: View {
  let fit: LessonFit

  var body: some View {
    GroupBox {
      VStack(alignment: .leading, spacing: 12) {
        if let course = fit.course {
          Label {
            VStack(alignment: .leading, spacing: 2) {
              Text(course.title)
                .typeStyle(.body.weight(.semibold))
              Text(
                "\(course.chapterCount) chapters\u{00A0}· about \(studyDuration(minutes: max(1, (course.minutes + 30) / 60) * 60))",
                tableName: "Player", comment: "A course's size at the end of a guest's lesson"
              )
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
            }
          } icon: {
            Image(systemName: "book")
          }
        }

        VStack(alignment: .leading, spacing: 6) {
          // Two faces never share a baseline: as on main, they're level by their middles.
          HStack(alignment: .center) {
            Text(fit.chapterTitle)
              .typeStyle(.meta.weight(.medium))
            Spacer()
            Text(
              "\(fit.lessonNumber) of \(fit.lessonCount) lessons", tableName: "Player",
              comment: "The lesson's place in its chapter"
            )
            .typeStyle(.data)
            .foregroundStyle(.mutedForeground)
          }

          MeterParts(
            parts: (0..<max(1, fit.lessonCount)).map {
              MeterParts.Part(fill: $0 < fit.lessonNumber ? .color(.success) : .track)
            })
        }
      }
    } label: {
      Text(
        "This is part of", tableName: "Player"
      )
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)
    }
  }
}

extension LessonRunRefusal {
  /// The refusal as the limit every limit notice reads; a lesson that failed or is gone has none.
  var limit: HelpLimit? {
    switch self {
    case .slowDown(let until):
      .slowDown(until: until)
    case .limitReached(let tier, .last30Days(let availableAt, _)):
      .usedUp(tier: tier.learnerTier, availableAt: availableAt)
    case .limitReached(let tier, let period):
      .limitReached(period: period.helpPeriod, tier: tier.learnerTier)
    case .failed, .notFound:
      nil
    }
  }
}

extension LessonRunRefusal.Tier {
  fileprivate var learnerTier: LearnerTier {
    switch self {
    case .guest: .guest
    case .free: .free
    case .plus: .plus
    }
  }
}

extension LessonRunRefusal.Period {
  /// `last30Days` is read as `usedUp` before it gets here.
  fileprivate var helpPeriod: HelpLimit.Period {
    switch self {
    case .day, .last30Days: .day
    case .total: .total
    }
  }
}

/// Main's `useWaitWords`: how a lesson's wait names it.
enum LessonWaitWords {
  static let notReady = LocalizedStringResource("This lesson isn’t ready yet", table: "Player")
  static let gettingReady = LocalizedStringResource("Getting your lesson ready", table: "Player")
  static let ready = LocalizedStringResource("Your lesson is ready", table: "Player")
  static let stopped = LocalizedStringResource(
    "We couldn’t get this lesson ready", table: "Player")
  static let start = LocalizedStringResource(
    "Start", table: "Player",
    comment: "[start-button] Starts a lesson from its wait screen.")
}

/// Main's `FirstLessonWait`: a goal's lesson 1 being written, the strip over the lessons to try. It
/// waits for Start, unlike any other lesson's wait, so nothing opens over the one the learner is
/// about to pick.
struct FirstLessonWaitView: View {
  let outline: LessonOutline
  let writing: LessonPlayerStore.LessonWriting
  let progress: GenerationWait
  let goalID: String?
  let holding: WaitHolding?
  let write: () -> Void

  @State private var openedAt = Date.now

  var body: some View {
    WaitScreen(
      tried: goalID.map { .wait(goalId: $0) } ?? .entry,
      stepsTitle: Text(Self.writing),
      ready: holding.map { WaitReady(label: Text(LessonWaitWords.start), action: $0.moveOn) }
    ) {
      WaitPanel {
        if holding != nil {
          ReadyStrip(title: Text(verbatim: outline.title), arrives: true)
        } else if writing == .failed {
          StoppedStrip(failure: .generation, retry: write)
        } else {
          WaitStrip(
            label: Text(Self.writing), seconds: GenerationWait.usualSeconds(progress.kind),
            since: progress.runStartedAt ?? openedAt
          ) {
            progress.shownShare(at: $0)
          }
        }
      }
    } progress: {
      Section {
        GenerationTimeline(
          wait: progress, failure: writing == .failed ? .generation : nil, act: write)
      }
      .listRowSeparator(.hidden)
    }
    .measuresWait(
      surface: "lessonWait", contentKind: "lesson", isActive: holding == nil, goalID: goalID)
  }

  static var writing: LocalizedStringResource {
    LocalizedStringResource(
      "Writing lesson 1", table: "Onboarding",
      comment: "The strip over a wait while the learner's first lesson is written")
  }
}

/// Main's `LessonWaiting`: the lesson's description, how its writing stands, and something ready
/// to do meanwhile. Only the learner asks for the lesson to be written: it runs AI.
struct LessonWaitingView: View {
  let outline: LessonOutline
  let writing: LessonPlayerStore.LessonWriting
  let progress: GenerationWait
  var alternative: Components.Schemas.ReadyAlternative?
  /// The learner's active goal, whose clock the wait joins.
  var goalID: String?
  var holding: WaitHolding?
  let write: () -> Void

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 24) {
        page
        shownAlternative
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .listRowEdges()
      .scenePadding(.vertical)
    }
    .readableColumn(680)
    .bottomBar {
      if holding == nil, writing == .notStarted {
        Button(action: write) {
          Text(
            "Prepare", tableName: "Player")
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      }
    }
    .announcesStatus(notWrittenLine)
    .measuresWait(
      surface: "lessonWait", contentKind: "lesson", isActive: writing == .writing || holding != nil,
      goalID: goalID
    )
  }

  private var page: some View {
    VStack(alignment: .leading, spacing: 24) {
      Text(outline.description)
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)

      status
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  @ViewBuilder
  private var status: some View {
    switch (holding, writing) {
    case (nil, .notStarted):
      LessonNoticeText(
        title: Text(LessonWaitWords.notReady), description: Text(Self.startTakesMinutes))
    case (nil, .refused(let refusal)):
      LessonUnavailableView(refusal: refusal, isNotice: true, retry: write)
    case (nil, .setAside):
      LessonNoticeText(title: Text(Self.setAsideTitle), description: Text(Self.setAsideLine))
    case (nil, .failed):
      Text(LessonWaitWords.stopped)
        .typeStyle(.screenTitle)

      // A run that reported a phase stopped there; otherwise it never got going.
      GenerationTimeline(
        wait: progress,
        failure: progress.phases.contains(where: \.isReported) ? .generation : .notStarted,
        act: write)
    case (_?, _), (nil, .writing), (nil, .written):
      VStack(alignment: .leading, spacing: 24) {
        if holding == nil {
          LessonNoticeText(
            title: Text(LessonWaitWords.gettingReady), description: Text(Self.keepsGoing))
        } else {
          Text(LessonWaitWords.ready)
            .typeStyle(.screenTitle)
        }

        GenerationTimeline(
          wait: holding == nil && writing == .writing ? progress : progress.finished)
      }
    }
  }

  /// Until the lesson is ready.
  private var shownAlternative: LessonWaitAlternative? {
    guard let alternative, holding == nil, writing != .written else {
      return nil
    }

    return LessonWaitAlternative(alternative: alternative)
  }

  private var notWrittenLine: String? {
    guard holding == nil else {
      return nil
    }

    return switch writing {
    case .refused(let refusal): LessonUnavailableView(refusal: refusal) {}.said
    case .setAside:
      [String(localized: Self.setAsideTitle), String(localized: Self.setAsideLine)]
        .joinedSentences()
    default: nil
    }
  }

  private static let keepsGoing = LocalizedStringResource(
    "It keeps going if you leave.", table: "Player")

  private static let startTakesMinutes = LocalizedStringResource(
    "Getting it ready takes a few minutes.", table: "Player")

  private static let setAsideTitle = LocalizedStringResource(
    "This lesson isn’t available", table: "Player")

  private static let setAsideLine = LocalizedStringResource(
    "Your plan goes on without it.", table: "Player")
}

/// Main's notice under a lesson's description: what happened in medium words, then its line.
private struct LessonNoticeText: View {
  let title: Text
  let description: Text

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      title
        .typeStyle(.screenTitle)
        .foregroundStyle(Color(.foreground))

      description
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .combine)
  }
}

/// Main's `Alternative`: a lesson that's written, or the reviews that are due, ready to do now.
private struct LessonWaitAlternative: View {
  @Environment(AppRouter.self) private var router

  let alternative: Components.Schemas.ReadyAlternative

  var body: some View {
    if case .ReadyAlternativeUnknown = alternative { EmptyView() } else { content }
  }

  private var content: some View {
    VStack(alignment: .leading, spacing: 8) {
      SectionTitle(
        Text(
          "Ready to start now", tableName: "Player",
          comment:
            "Heading over a lesson or review the learner can start now, while or instead of the lesson that isn't ready."
        ))

      Button(action: open) {
        ListRow(title) {
          KindMark(kind: kind)
        }
        .disclosureChevron()
        .padding(.horizontal, 10)
        .padding(.vertical, 11)
        .frame(minHeight: 44)
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .padding(.horizontal, -10)
    }
  }

  private var kind: LearnKind {
    if case .ReadyAlternativeLesson = alternative { .lesson } else { .review }
  }

  private var title: Text {
    switch alternative {
    case .ReadyAlternativeUnknown: Text(verbatim: "")
    case .ReadyAlternativeLesson(let lesson):
      Text(lesson.title)
    case .ReadyAlternativeReview(let review):
      Text(
        "Review \(review.dueSkills) ideas", tableName: "Player",
        comment: "Opens Today, where the ideas due for review are: ready while a lesson is written")
    }
  }

  private func open() {
    switch alternative {
    case .ReadyAlternativeUnknown: break
    case .ReadyAlternativeLesson(let lesson):
      router.dismissTask()
      router.open(.lesson(lessonId: lesson.lessonId))
    case .ReadyAlternativeReview:
      router.showRoot(of: .today)
    }
  }
}

struct LessonGuestGateView: View {
  @Environment(\.lessonGuestStart) private var guestStart
  @Environment(\.lessonPlayerRoutes) private var routes
  @State private var starting = VisitRequest<Bool>()

  /// A catalog tap already chose the lesson. A link still needs an explicit start.
  let outline: LessonOutline?

  var body: some View {
    Group {
      if outline == nil, guestStart.start != nil, starting.outcome != false {
        ProgressView()
          .frame(maxWidth: .infinity, maxHeight: .infinity)
          .onAppear { start() }
      } else {
        GateScreen(
          title: outline.map { Text($0.title) }
            ?? Text("We couldn’t open this lesson", tableName: "Player"),
          symbol: "book"
        ) {
          if let outline {
            Text(outline.description)
            if starting.outcome == false {
              FailureLine(
                message: LocalizedStringResource("We couldn’t open this lesson", table: "Player"))
            }
          }
        } actions: {
          if guestStart.start != nil {
            BusyButton(isBusy: starting.isRunning) {
              start()
            } label: {
              if starting.outcome == false {
                Text("Try again", tableName: "Player")
              } else {
                Text(LessonWaitWords.start)
              }
            }
            .buttonStyle(.mainAction)
          }
          if guestStart.start == nil || starting.outcome == false {
            Button {
              routes.signIn()
            } label: {
              Text("Log in", tableName: "Player")
            }
            .buttonStyle(.outline)
          }
        }
      }
    }
    .onDisappear { starting.leave() }
  }

  private func start() {
    guard let start = guestStart.start, !starting.isRunning, starting.outcome != true else {
      return
    }
    starting.run { await start() }
  }
}

struct LessonPlayerRoutes: Sendable {
  let signIn: @MainActor @Sendable () -> Void
  /// "Build my plan" after a guest's lesson: the lesson's course as their goal, from its chapter
  /// when that's where they began (`chapterId`), else from the course's start (`.courseStart`).
  let startCourse: @MainActor @Sendable (_ courseId: String, _ chapterId: String?) -> Void
  let startGoal: @MainActor @Sendable (_ goal: String) -> Void

  static let none = LessonPlayerRoutes(signIn: {}, startCourse: { _, _ in }, startGoal: { _ in })
}

extension EnvironmentValues {
  @Entry var lessonPlayerRoutes: LessonPlayerRoutes = .none
}
