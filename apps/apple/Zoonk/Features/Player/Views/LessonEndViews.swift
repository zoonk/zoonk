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
  @Environment(\.lessonPlayerRoutes) private var routes
  @Environment(StudySessionStore.self) private var sessions
  @State private var showsSaveReport = false
  let completion: LessonPlayerState.Completion
  let correct: Int
  let answered: Int
  let soundsEnabled: Bool
  var guestEnding: LessonGuestEnding?
  /// A spread shows the lesson's map under what was done; one column keeps it in the menu.
  var lesson: PlayableLesson?
  var ending: LessonEndSlot?
  /// "Not now" on the offer to check the level; false when it didn't save.
  var dismissPlacementOffer: () async -> Bool = { false }
  let finish: () -> Void
  let close: () -> Void

  private var isStopping: Bool { stopping.isRunning }
  private var stopFailed: Bool { stopping.outcome ?? false }
  @State private var stopping = VisitRequest<Bool>()
  /// Held above the split, which a resize draws again: true once "Not now" saved, false when it
  /// failed.
  @State private var offerDismissal = VisitRequest<Bool>()

  var body: some View {
    end
      .feedbackSheet(
        isPresented: $showsSaveReport,
        context: FeedbackContext(screen: "lesson-end", reportType: .saveFailure), isReport: true
      )
      .onDisappear {
        stopping.leave()
        offerDismissal.leave()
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
        goalID: completion.summary?.finishedChapter?.goalId, soundsOverride: soundsEnabled
      ) { next in
        ending.content(completion, correct, answered)
          .bottomBar {
            if let next {
              ResultContinueButton(action: next)
            } else {
              endingDone(ending)
            }
          }
      } wayOn: {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Done", table: "Player", comment: "[button] Leaves the lesson after finishing it."),
          action: ending.done)
      }
    } else if completion.status == .saved, let summary = completion.summary {
      if let moment = handsStory(summary) {
        // The page the save showed stays until the session beneath takes the story over.
        lessonEnd
          .task { handOff(moment, beats: beats(summary)) }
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

  /// A day's lesson over the session, with nothing of its own to lead to, leaves its story to the
  /// session, which ends it on Up next.
  private func handsStory(_ summary: LessonCompletionSummary) -> BlockMoment? {
    guard let moment = summary.block, summary.placementOffer == nil, planReveal == nil,
      guestEnding == nil, router.tasks.dropLast().last == .session
    else { return nil }

    return moment
  }

  private func handOff(_ moment: BlockMoment, beats: [StoryBeat]) {
    var instant = Transaction()
    instant.disablesAnimations = true

    withTransaction(instant) {
      router.playback.finish(lesson: moment, beats: beats, soundsEnabled: soundsEnabled)
      router.dismissTask()
    }
  }

  /// A saved lesson tells its story; what it leads to (a test, a level check, the plan, a guest's
  /// account) is its last page, and without any the last screen holds the way on.
  private func story(_ summary: LessonCompletionSummary) -> some View {
    Story(
      beats: beats(summary), goalID: summary.finishedChapter?.goalId ?? summary.block?.goalId,
      testedOut: completion.testedOut, live: true, soundsOverride: soundsEnabled,
      end: hasLeads ? { end in AnyView(leads(end)) } : nil,
      lastActions: hasLeads ? nil : { AnyView(storyActions) },
      lastNote: stopFailure)
  }

  private func beats(_ summary: LessonCompletionSummary) -> [StoryBeat] {
    if let story = summary.story {
      return story.shownBeats
    }

    let id = summary.block?.blockId ?? lesson?.id ?? "lesson"
    let done = StoryBeat.Done(
      id: "done:\(id)", brainPower: summary.brainPower, correct: correct, total: answered,
      netScore: nil, seconds: summary.seconds, taskKind: .learn)

    return [.done(done)]
      + StoryBeat.earned(
        from: summary.day, chapter: summary.finishedChapter.map { ($0.chapterId, $0.title) },
        id: id)
  }

  private var hasLeads: Bool {
    block?.testChapterID != nil
      || (completion.summary?.placementOffer != nil && offerDismissal.outcome != true)
      || planReveal != nil || guestEnding != nil
  }

  /// The page after the story when the lesson leads somewhere: its offers over the way on.
  private func leads(_ end: StoryEnd) -> some View {
    page {
      testOut
      levelCheckOffer
      planRevealRow
      guestEndingView
    }
    .taskProgressBar(end.dots)
    .bottomBar(note: stopFailure) {
      if let back = end.back {
        StepBackButton(
          label: Text("Back", tableName: "Session", comment: "Goes to the story's previous screen"),
          action: back)
      }

      actionBar
    }
  }

  /// The way on in the story's bar: "Stop for today" inside a day, then Continue.
  @ViewBuilder
  private var storyActions: some View {
    if let moment = block, !moment.sessionCompleted {
      PracticeSecondaryButton(
        title: LocalizedStringResource(
          "Stop for today", table: "Session", comment: "Ends the session for today"),
        icon: nil, isBusy: isStopping
      ) {
        stopForToday(sessionID: moment.sessionId)
      }
    }

    PracticeMainButton(
      title: LocalizedStringResource(
        "Continue", table: "Player", comment: "Leaves the finished lesson"),
      isDisabled: isStopping, action: goOn)
  }

  /// The next lesson opens in the player when it's ready; anything else is the session's to open.
  private func goOn() {
    if let moment = block, let next = moment.next, !moment.sessionCompleted,
      next.opensInPlayer, let lessonID = next.block.lessonId, let blockID = next.block.id
    {
      router.dismissTask()
      router.openStudy(
        .instantLesson(lessonID: lessonID, sessionID: moment.sessionId, opening: .block(blockID)))
    } else {
      close()
    }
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
        testOut
        levelCheckOffer
        planRevealRow
        guestEndingView
      }
      .bottomBar(note: stopFailure) { actionBar }
    } single: {
      page {
        moment
        testOut
        levelCheckOffer
        planRevealRow
        guestEndingView
      }
      .bottomBar(note: stopFailure) { actionBar }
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
        firstMessage: LocalizedStringResource(
          "That didn't go through. Your answers are kept.", table: "Player",
          comment: "Under the title of a finished lesson whose save failed, above Try again"),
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
    case .failed:
      Text(
        "Your lesson isn't saved yet", tableName: "Player",
        comment: "Title at a lesson's end when saving it failed")
    case .ready, .saved:
      if completion.testedOut {
        Text(
          "You already knew this", tableName: "Player",
          comment: "Title after \"I already know this\" passed every check")
      } else {
        Text("Lesson complete", tableName: "Player", comment: "Title at the end of a lesson")
      }
    }
  }

  /// Saved answers can reopen a lesson at its end, but finishing may start memory work, so it waits
  /// for the learner's tap.
  private var finishReady: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(
        "Nothing left to answer", tableName: "Player",
        comment: "Title of a lesson opened again with every step answered, before Finish saves it"
      )
      .typeStyle(.section)
      .accessibilityAddTraits(.isHeader)

      Text(
        "Finish to see how it went.", tableName: "Player",
        comment: "Under the title of a lesson opened again with every step answered"
      )
      .foregroundStyle(.mutedForeground)
    }
  }

  private var block: BlockMoment? {
    completion.status == .saved ? completion.summary?.block : nil
  }

  /// The chapter test's line, the one thing about what's next the end shows: Continue opens it.
  @ViewBuilder
  private var testOut: some View {
    if let block, let chapterID = block.testChapterID {
      TestOutLine(isNextChapter: block.testOutOffer == nil) {
        router.dismissTask()
        router.open(.testOut(chapterId: chapterID))
      }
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

  /// Main's `LessonCompletionPlan`: what the goal's first lesson leads to before its plan was seen.
  @ViewBuilder
  private var planRevealRow: some View {
    if let planReveal {
      VStack(alignment: .leading, spacing: 8) {
        SectionLabel(
          Text("What's next", tableName: "Player", comment: "Header over where a lesson leads"))

        ListRow(planRevealTitle(planReveal), description: Text(planReveal.goalTitle)) {
          if planReveal.planReady {
            StatusMark(status: .done)
          } else {
            Image(systemName: "map")
          }
        }
        .accessibilityElement(children: .combine)
      }
    }
  }

  private func planRevealTitle(_ planReveal: PlanRevealLead) -> Text {
    if planReveal.planReady {
      Text(
        "Your plan is ready", tableName: "Player",
        comment: "At a first lesson's end: the goal's plan was built meanwhile")
    } else {
      Text(
        "Building your plan", tableName: "Player",
        comment: "At a first lesson's end: the goal's plan is still being built")
    }
  }

  /// The plan's setup takes it from here: its wait while the plan is built, daily time when it's
  /// unanswered, then the reveal. A setup already under the lesson is gone back to.
  private func seePlan(_ lead: PlanRevealLead) {
    router.dismissTask()

    switch router.tasks.last {
    case .goalSetup(let goalID)? where goalID == lead.goalID:
      break
    case .startGoal?:
      break
    default:
      router.open(.goalSetup(goalId: lead.goalID))
    }
  }

  @ViewBuilder
  private var guestEndingView: some View {
    if completion.status == .saved, let guestEnding {
      LessonGuestEndingView(ending: guestEnding)
    }
  }

  @ViewBuilder
  private var actionBar: some View {
    // As on main, a guest's ending leads with Build my plan, and the close button leaves.
    if let guestEnding, completion.status == .saved {
      guestActions(guestEnding)
    } else if guestEnding == nil || completion.status == .ready || completion.status == .failed {
      Group {
        switch completion.status {
        case .ready:
          Button(action: finish) {
            Text(
              "Finish", tableName: "Player",
              comment: "[finish-button] Saves a lesson answered in an earlier sitting"
            )
          }
        case .failed:
          Button(action: finish) {
            Text("Try again", tableName: "Player", comment: "Tries saving the lesson again")
          }
        case .saved where planReveal != nil:
          Button {
            if let planReveal {
              seePlan(planReveal)
            }
          } label: {
            Text(
              "See plan", tableName: "Player",
              comment: "Ends a goal's first lesson for the plan the learner hasn't seen yet"
            )
          }
        case .saving, .saved:
          // Inside a day the learner can end it here; the day's last block only goes on.
          if let moment = completion.summary?.block, !moment.sessionCompleted {
            BusyButton(isBusy: isStopping) {
              stopForToday(sessionID: moment.sessionId)
            } label: {
              Text("Stop for today", tableName: "Session", comment: "Ends the session for today")
            }
            .buttonStyle(.outline)
            // Enter stays Continue's.
            .keyboardShortcut(nil)
          }

          Button(action: goOn) {
            Text("Continue", tableName: "Player", comment: "Leaves the finished lesson")
          }
          .disabled(completion.status == .saving || isStopping)
        }
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }

  /// A guest's way on: saving, then the main action last.
  @ViewBuilder
  private func guestActions(_ ending: LessonGuestEnding) -> some View {
    Button {
      routes.signIn()
    } label: {
      Text(
        "Create a free account", tableName: "Player",
        comment: "A guest creates an account at the end of a lesson")
    }
    .buttonStyle(.outline)

    Button {
      if let course = ending.fit?.course {
        routes.startCourse(course.id, course.startChapterId)
      } else {
        routes.startGoal(ending.fit?.course?.title ?? ending.lessonTitle)
      }
    } label: {
      Text("Build my plan", tableName: "Player", comment: "Starts a plan from a guest's lesson")
    }
    .buttonStyle(.mainAction)
    .keyboardShortcut(.defaultAction)
  }

  private var stopFailure: BarNote? {
    stopFailed
      ? BarNote(
        LocalizedStringResource(
          "We couldn't stop for today. Try again.", table: "Session",
          comment: "Stopping for today failed"))
      : nil
  }

  /// The session's screen under the lesson then shows the day's summary.
  private func stopForToday(sessionID: String) {

    stopping.run {
      var outcome: Bool = false

      let result = await sessions.stop(sessionID: sessionID, in: router.playback)
      guard !Task.isCancelled else { return nil }
      switch result {
      case .done:
        close()
      case .failed:
        outcome = true
      case .obsolete:
        break
      }

      return outcome
    }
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
        Text("Try again", tableName: "Player", comment: "Tries opening the lesson again")
      }
    case .slowDown:
      if isNotice {
        Button(action: retry) {
          Text("Try again", tableName: "Player", comment: "Tries opening the lesson again")
        }
      }
    case .limitReached(tier: .free, _):
      SubscribeButton()
    case .limitReached(tier: .guest, _):
      Button {
        routes.signIn()
      } label: {
        Text(
          "Create a free account", tableName: "Player",
          comment: "Opens account creation for a guest")
      }
    case .limitReached(tier: .plus, _), .notFound:
      if !isNotice {
        Button {
          dismiss()
        } label: {
          Text("Back", tableName: "Player", comment: "Leaves a lesson that can't open")
        }
      }
    }
  }

  private var title: LocalizedStringResource {
    switch refusal {
    case .failed:
      LocalizedStringResource(
        "We couldn't open this lesson", table: "Player", comment: "A lesson failed to open")
    case .slowDown:
      LocalizedStringResource(
        "Take a short break", table: "Player", comment: "Fair use spaces new lessons out")
    case .notFound:
      LocalizedStringResource(
        "This lesson isn't available", table: "Player", comment: "The lesson doesn't exist anymore")
    case .limitReached:
      refusal.limit?.words(.lessons, now: now).title
        ?? LocalizedStringResource(
          "We couldn't open this lesson", table: "Player", comment: "A lesson failed to open")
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
        localized: "Everything you learned comes with you.", table: "Player",
        comment: "A guest used the lessons they can try; signing up keeps their progress")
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

struct LessonGuestEnding: Hashable {
  let lessonTitle: String
  let fit: LessonFit?
}

private struct LessonGuestEndingView: View {
  let ending: LessonGuestEnding

  var body: some View {
    VStack(alignment: .leading, spacing: 20) {
      if let fit = ending.fit {
        GroupBox {
          VStack(alignment: .leading, spacing: 12) {
            if let course = fit.course {
              Label {
                VStack(alignment: .leading, spacing: 2) {
                  Text(course.title)
                    .typeStyle(.body.weight(.semibold))
                  Text(
                    "\(course.chapterCount) chapters\u{00A0}· about \(studyDuration(minutes: max(1, (course.minutes + 30) / 60) * 60)) at your pace",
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
              HStack(alignment: .firstTextBaseline) {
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
            "This is part of", tableName: "Player",
            comment: "Above the course a guest's lesson is in")
        }
      }

      Label {
        Text(
          "Save your progress and a quick review comes back to help it stick.", tableName: "Player",
          comment:
            "At the end of a guest's lesson: once saved, Zoonk brings back a quick review later")
      } icon: {
        Image(systemName: "calendar.badge.clock")
      }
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

/// Main's `useWaitWords`: a challenge's wait names a challenge, since the learner tapped one.
enum LessonWaitWords {
  case lesson
  case challenge

  init(_ kind: GenerationWait.Kind) {
    self = kind == .challenge ? .challenge : .lesson
  }

  var notReady: LocalizedStringResource {
    switch self {
    case .lesson: LocalizedStringResource("This lesson isn't ready yet", table: "Player")
    case .challenge: LocalizedStringResource("This challenge isn't ready yet", table: "Player")
    }
  }

  var gettingReady: LocalizedStringResource {
    switch self {
    case .lesson: LocalizedStringResource("Getting your lesson ready", table: "Player")
    case .challenge: LocalizedStringResource("Getting your challenge ready", table: "Player")
    }
  }

  var ready: LocalizedStringResource {
    switch self {
    case .lesson: LocalizedStringResource("Your lesson is ready", table: "Player")
    case .challenge: LocalizedStringResource("Your challenge is ready", table: "Player")
    }
  }

  var stopped: LocalizedStringResource {
    switch self {
    case .lesson: LocalizedStringResource("We couldn't get this lesson ready", table: "Player")
    case .challenge:
      LocalizedStringResource("We couldn't get this challenge ready", table: "Player")
    }
  }

  var start: LocalizedStringResource {
    LocalizedStringResource(
      "Start", table: "Player",
      comment: "[start-button] Starts a lesson or challenge from its wait screen.")
  }
}

/// Main's `LessonWaiting`: the lesson's description, how its writing stands, and something ready
/// to do meanwhile. Only the learner asks for the lesson to be written: it runs AI.
struct LessonWaitingView: View {
  let outline: LessonOutline
  let kind: LessonWaitWords
  let writing: LessonPlayerStore.LessonWriting
  let progress: GenerationWait
  var alternative: Components.Schemas.ReadyAlternative?
  var warmUpID: String?
  /// The learner's active goal, whose clock the wait and its quiz join.
  var goalID: String?
  var holding: WaitHolding?
  let write: () -> Void

  /// Main's `useGenerationStepLabel` under a title that already says the lesson is getting ready.
  private func stripLabel(title: Text) -> Text {
    if holding != nil {
      return Text(
        LocalizedStringResource(
          "lessonWaitDone", defaultValue: "Done", table: "Player",
          comment:
            "[completion-status] The wait progress strip once a lesson or challenge is ready."))
    }

    guard writing == .writing, let step = progress.phases.first(where: { $0.state == .working })
    else {
      return title
    }

    return Text(step.label)
  }

  var body: some View {
    Group {
      if let warmUpID {
        let title = Text(holding == nil ? kind.gettingReady : kind.ready)
        let shown = holding == nil && writing == .writing ? progress : progress.finished

        WaitScreen(
          deck: WaitDeck(id: warmUpID), goalID: goalID, progressTitle: title,
          ready: holding.map { holding in
            WaitReady(label: Text(kind.start), action: holding.moveOn)
          },
          ended: writing == .failed
        ) {
          WaitStatusStrip(
            label: stripLabel(title: title), isDone: holding != nil,
            share: { shown.shownShare(at: $0) })
        } progress: {
          Section {
            page
          }
          .listRowBackground(Color.clear)
          .listRowSeparator(.hidden)

          if let shownAlternative {
            Section {
              shownAlternative
            }
            .listRowBackground(Color.clear)
            .listRowSeparator(.hidden)
          }
        }
      } else {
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
      }
    }
    .bottomBar {
      if holding == nil, writing == .notStarted {
        Button(action: write) {
          Text(
            "Prepare", tableName: "Player",
            comment: "Starts making a lesson that isn't ready yet; it opens once it's ready")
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
      LessonNoticeText(title: Text(kind.notReady), description: Text(Self.startTakesMinutes))
    case (nil, .refused(let refusal)):
      LessonUnavailableView(refusal: refusal, isNotice: true, retry: write)
    case (nil, .setAside):
      LessonNoticeText(title: Text(Self.setAsideTitle), description: Text(Self.setAsideLine))
    case (nil, .failed):
      Text(kind.stopped)
        .typeStyle(.screenTitle)

      // A run that reported a phase stopped there; otherwise it never got going.
      GenerationTimeline(
        wait: progress,
        failure: progress.phases.contains(where: \.isReported) ? .generation : .notStarted,
        act: write)
    case (_?, _), (nil, .writing), (nil, .written):
      VStack(alignment: .leading, spacing: 24) {
        if holding == nil {
          LessonNoticeText(title: Text(kind.gettingReady), description: Text(Self.takesMinutes))
        } else {
          Text(kind.ready)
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

  private static let takesMinutes = LocalizedStringResource(
    "It takes a few minutes, and keeps going if you leave.", table: "Player",
    comment: "How long making a lesson takes; it goes on when the learner leaves")

  private static let startTakesMinutes = LocalizedStringResource(
    "Getting it ready takes a few minutes.", table: "Player")

  private static let setAsideTitle = LocalizedStringResource(
    "This lesson isn't available", table: "Player",
    comment: "Every draft of a lesson was held back by its quality checks")

  private static let setAsideLine = LocalizedStringResource(
    "Your plan goes on without it.", table: "Player",
    comment: "Every draft of a lesson was held back by its quality checks")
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
      Text(
        "Ready to start now", tableName: "Player",
        comment:
          "Heading over a lesson or review the learner can start now, while or instead of the lesson that isn't ready"
      )
      .typeStyle(.label)
      .foregroundStyle(.mutedForeground)
      .accessibilityAddTraits(.isHeader)

      Button(action: open) {
        HStack(spacing: 12) {
          KindMark(kind: kind)

          title
            .typeStyle(.rowTitle)
            .foregroundStyle(Color(.foreground))
            .frame(maxWidth: .infinity, alignment: .leading)

          DisclosureChevron()
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 11)
        .frame(minHeight: 44)
        .background(.muted, in: .rect(cornerRadius: Radius.lg, style: .continuous))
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
  private var isStarting: Bool { starting.isRunning }
  private var startFailed: Bool { starting.outcome ?? false }
  @State private var starting = VisitRequest<Bool>()

  let outline: LessonOutline
  let reload: () -> Void

  var body: some View {
    GateScreen(title: Text(outline.title), symbol: "book") {
      Text(outline.description)
    } actions: {
      if let start = guestStart.start {
        BusyButton(isBusy: isStarting) {
          starting.run {
            var outcome: Bool = false

            let saved = await start()
            guard !Task.isCancelled else { return nil }
            if saved {
              reload()
            } else {
              outcome = true
            }

            return outcome
          }
        } label: {
          Text(LessonWaitWords.lesson.start)
        }
        .buttonStyle(.mainAction)

        if startFailed {
          FailureLine(
            message: LocalizedStringResource(
              "We couldn't open this lesson", table: "Player",
              comment: "A lesson failed to open")
          )
          .typeStyle(.note)
        }
      } else {
        Button {
          routes.signIn()
        } label: {
          Text("Log in", tableName: "Player", comment: "A visitor signs in to play a lesson")
        }
        .buttonStyle(.mainAction)
      }
    }
    .onDisappear {
      starting.leave()
    }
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
