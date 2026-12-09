import SwiftUI

struct TodayDayView: View {
  @Environment(\.horizontalSizeClass) private var horizontalSizeClass
  @Environment(\.isCoveredByTask) private var isCovered
  @Environment(AppRouter.self) private var router
  @Environment(TodayStore.self) private var store
  @Environment(PlanStore.self) private var plans

  let view: TodayView

  @State private var busy: Tap?
  @State private var tapTask = VisitRequest<Tap>()

  private var failed: Tap? { tapTask.outcome }
  @State private var disclosures = TodayDisclosures()
  @State private var writingStalled = false
  /// The notice Today opened with stays while the learner is here, so answering it shows what the
  /// answer did; the next waits for the next visit. Today opens on its first settled read, not on
  /// the stored one shown while a newer read loads.
  @State private var shownNotice: TodayView.Notice?
  /// The Focus test's Not now; true once it saved.
  @State private var focusTestDismissal = VisitRequest<Bool>()
  @State private var rebuildRetry = VisitRequest<Bool>()
  @State private var examChecklist: Set<ExamView.ChecklistItem> = []
  @State private var examChoice: PlanEditor?
  @State private var examChoiceDraft: [String] = []
  @State private var adjusting: AdjustPlanSheet.Section?
  @State private var answeredUpload: AnsweredUpload?
  /// The upload request's Not now; true once it saved.
  @State private var uploadDismissal = VisitRequest<Bool>()
  /// Today stops carrying an insight once it's answered, so its card keeps it to show the answer.
  @State private var answeredInsight: MemoryInsight?
  @State private var insightAnswers: [String: Bool] = [:]
  @State private var repricedInsights: [String: MemoryInsight] = [:]
  @State private var insightAnswer = VisitRequest<InsightAnswer>()
  @State private var uploadComposer = MaterialComposer(capacity: 1)
  @State private var suggestedGoalAnswer = SuggestedGoalAnswer()
  /// The moment of the next free lesson that Today already read the day again for.
  @State private var rereadForLessonsAt: Date?

  enum Tap: Equatable {
    case archive
    case block(Int)
    case catchUp
    case keepLearning
    case keepStudying
    case main
    case mission(Int)
    case planChange
    case prepare
    case skip(Int)
    case upNextLesson
  }

  var body: some View {
    ScrollViewReader { scroller in
      // The day's list keeps its sections as the aside comes and goes beside it, so a card's open
      // sheet and what was done in it stay through a rotation, a resize or a fold.
      PaneBeside(paneEdge: .trailing, primaryShare: 0.55) {
        ZoonkList {
          UnfinishedGoalSection()
          aside(leadsNotice: false)
          TodayPracticeSection(goalID: view.goal.id, language: language)
        }
      } content: { isBeside in
        ZoonkList {
          ForEach(TodayPart.order(isBeside: isBeside), id: \.self) { part in
            switch part {
            case .header: header
            case .notice:
              if isBeside || !noticeIsRow {
                notice
              }
            case .day: day
            case .rest: rest
            }
          }
        }
        .modifier(actionBar)
      }
      // A new visit folds the day's later blocks out from under a learner who'd scrolled down them,
      // which the list alone leaves scrolled past them.
      .onChange(of: disclosures.showsMore) {
        if !disclosures.showsMore {
          scroller.scrollTo(TodaySessionSection.moreFold, anchor: nil)
        }
      }
    }
    .announcesStatus(TodayDayStatus(view: view, writingStalled: writingStalled)?.announcement)
    .onAppear(perform: startVisit)
    .onChange(of: isCovered) {
      if isCovered {
        tapTask.leave()
        rebuildRetry.leave()
      } else {
        startVisit()
      }
    }
    .onChange(of: settledNotice) {
      if shownNotice == nil {
        shownNotice = settledNotice
        countNotice()
      }
    }
    .onChange(of: examChoice != nil) {
      if examChoice != nil {
        holdShownNotice()
      }
    }
    // Its open state is kept above the panes, so it outlives a proposal that's answered here, answered
    // elsewhere or replaced by a newer edit; main's sheet closes with it.
    .onChange(of: asksPlanChange) {
      if !asksPlanChange {
        disclosures.planChange = false
      }
    }
    .modifier(LanguageTodayLoading(goal: view.goal))
    .sheet(item: $adjusting) { section in
      TodayAdjustPlanSheet(goalID: view.goal.id, section: section)
        .zoonkSheet()
    }
    .task(id: view.session.localDate) {
      await refreshAtDayEnd()
    }
    .task(id: followedLessonIDs) {
      await store.followWriting(lessonIDs: followedLessonIDs)
    }
    .task(id: view.isAwaitingOutlines && !isCovered ? view : nil) {
      await rereadWhileOutlining()
    }
    .task(id: lessonsReturnAt) {
      await rereadWhenLessonsReturn()
    }
    .task(id: view.rebuild) {
      store.sawRebuild(in: view)

      if view.rebuild == .preparing {
        await store.followRebuild(goalID: view.goal.id)
      }
    }
    .onChange(of: view.rebuild != .failed && rebuildRetry.outcome != nil) { _, acknowledged in
      if acknowledged { rebuildRetry.outcome = nil }
    }
    .onDisappear {
      tapTask.leave()
      examChoice?.cancel()
      focusTestDismissal.leave()
      rebuildRetry.leave()
      insightAnswer.leave()
      suggestedGoalAnswer.leave()
      uploadDismissal.leave()
      uploadComposer.leave()
    }
  }

  /// What the aside's pane holds where the day has no room beside it.
  @ViewBuilder
  private var rest: some View {
    UnfinishedGoalSection()

    // Main's tablet column: missions beside the week, preparation beside practice.
    if horizontalSizeClass == .regular {
      BlockGridSection {
        aside(leadsNotice: true)
        TodayPracticeSection(goalID: view.goal.id, language: language)
      }
    } else {
      aside(leadsNotice: true)
      TodayPracticeSection(goalID: view.goal.id, language: language)
    }
  }

  private var header: some View {
    let lead = TodayDayLead(view: view, writingStalled: writingStalled)

    return Section {
      VStack(alignment: .leading, spacing: 6) {
        if view.isDayOff {
          TitleBuddy(expression: .sleepy)
        }

        PageHeader(dayTitle, supporting: dayLine) {
          if let dayTime {
            if let mockDay = view.mockDay {
              ShorterDayTime(
                time: dayTime, mockDay: mockDay, itemId: view.mockFunding?.planItemId,
                today: view.session.localDate)
            } else {
              BigQuantity(dayTime)
            }
          }
        }

        if !view.isWelcomeBack, view.lacksTime {
          Button {
            router.select(.plan)
          } label: {
            Text(
              "Adjust your plan", tableName: "Today", comment: "Opens the Plan to fit its lessons"
            )
            .disclosureChevron()
          }
          .buttonStyle(.plain)
          .typeStyle(.body.weight(.medium))
          .foregroundStyle(Color(.foreground))
        }

        MockScheduleNotice(today: view.session.localDate)

        if !lead.isEmpty {
          lead
        }
      }
    }
    .sectionSpacing(.compact)
  }

  /// Main's `useDayTitle`: the day's title says where the day stands, a day off, a done day, a
  /// return after days away.
  private var dayTitle: LocalizedStringResource {
    if view.hasOnlySkippedBlocks {
      return LocalizedStringResource("Nothing left for today", table: "Today")
    }

    if view.isDayOff {
      return LocalizedStringResource(
        "Day off", table: "Today", comment: "Today's title on a day the plan has no study.")
    }

    if view.session.state == .done {
      return LocalizedStringResource(
        "Done for today", table: "Today", comment: "Today's title once the day's list is done")
    }

    return view.isWelcomeBack
      ? LocalizedStringResource(
        "Welcome back", table: "Today", comment: "Today's title on a return after days away")
      : LocalizedStringResource("Today", table: "Today", comment: "Today tab's title")
  }

  /// Once the day ends, show time actually studied rather than the plan's estimate.
  private var dayTime: String? {
    let session = view.session

    if session.state == .done {
      let studied = session.week.days.first(where: \.isToday)?.minutes ?? 0

      return studied > 0
        ? String(
          localized: "\(studyDuration(minutes: studied)) studied", table: "Today",
          comment:
            "The time studied today, once the day's session is done; the argument is a duration like '23 min'"
        )
        : nil
    }

    return session.minutes.left > 0
      ? String(
        localized: "\(studyDuration(minutes: session.minutes.left)) left", table: "Today",
        comment: "The time still to go in today's session")
      : nil
  }

  private var actionBar: TodayActionBar {
    TodayActionBar(
      action: sessionAction,
      offers: TodaySessionAction.offers(view, writingStalled: writingStalled))
  }

  @ViewBuilder
  private var day: some View {
    TodaySessionSection(
      view: view, busy: busy, failed: failed, writingStalled: writingStalled,
      disclosures: $disclosures, open: open, prepare: prepareLessons, setSkipped: setSkipped)

    if !view.upNextLessons.isEmpty {
      TodayUpNextSection(view: view, busy: busy, failed: failed) { tap in
        run(tap) { await store.addExtraTime(in: view) }
      }
    }

    TodayMoreSection(
      view: view, busy: busy, failed: failed,
      addTime: { run(.keepLearning) { await store.addExtraTime(in: view) } },
      catchUp: {
        perform(.catchUp) { await store.catchUp(in: view) }
      })
  }

  private var sessionAction: TodaySessionAction {
    TodaySessionAction(
      view: view, busy: busy, failed: failed, writingStalled: writingStalled, open: open,
      prepare: prepareLessons, keepLearning: keepLearning, keepStudying: keepStudying,
      archive: archive)
  }

  private func keepStudying() {
    let goalId = view.goal.id
    perform(.keepStudying) {
      switch await plans.change(goalId: goalId, edits: [.fullCourse(true)]) {
      case .done(.invalid): .failed(.unavailable)
      case .done: .done(())
      case .failed(let error): .failed(error)
      case .obsolete: .obsolete
      }
    }
  }

  private func archive() {
    let goalId = view.goal.id
    perform(.archive) {
      switch await plans.setStatus(.archived, goalId: goalId) {
      case .done(.saved): .done(())
      case .done: .failed(.unavailable)
      case .failed(let error): .failed(error)
      case .obsolete: .obsolete
      }
    }
  }

  private func keepLearning() {
    run(.keepLearning) { await store.addExtraTime(in: view) }
  }

  private func prepareLessons() {
    perform(.prepare) { await store.prepareLessons(in: view) }
  }

  /// A proposal still waits for an answer, in the sheet its line opens.
  private var asksPlanChange: Bool {
    store.shownPlanChange(in: view).map { $0.decision == nil && $0.change.status == "proposed" }
      ?? false
  }

  @ViewBuilder
  private func planChange(grouped: Bool = false) -> some View {
    if let shown = store.shownPlanChange(in: view) {
      TodayPlanChangeSection(
        view: view, shown: shown, next: store.nextPlanChange(in: view),
        isOpen: $disclosures.planChange, isSaving: busy == .planChange,
        failed: failed == .planChange, rebuildRetry: rebuildRetry
      ) { decision in
        holdShownNotice()
        perform(.planChange) { await store.answer(shown.change, with: decision, in: view) }
      } showNext: {
        disclosures.planChange = false
        store.dropAnsweredPlanChange()
      } adjust: { section in
        adjusting = section
      }
      .grouped(grouped)
    }
  }

  private var followedLessonIDs: [String] {
    isCovered ? [] : view.writingLessonIDs
  }

  private var language: LanguageTodayView? {
    view.goal.kind == .language ? store.languageToday(goalID: view.goal.id).value : nil
  }

  @ViewBuilder
  private var notice: some View {
    switch shownNotice ?? view.notice {
    case .planChange:
      planChange()
    case .rebuild:
      if let rebuild = view.rebuild {
        Section {
          TodayRebuildRow(goalID: view.goal.id, rebuild: rebuild, retry: rebuildRetry)
        }
      }
    case .insight:
      if let insight = view.insight ?? answeredInsight {
        Section {
          MemoryInsightCard(
            insight: insight, today: view.session.localDate,
            dateKind: GoalDateKind(isExam: view.goal.kind == .exam),
            answer: Binding(
              get: { insightAnswers[insight.id] }, set: { insightAnswers[insight.id] = $0 }),
            repriced: Binding(
              get: { repricedInsights[insight.id] }, set: { repricedInsights[insight.id] = $0 }),
            saving: insightAnswer
          ) {
            holdShownNotice()
            answeredInsight = insight
          }
        }
        .listRowBackground(Color.clear)
      }
    case .practice:
      TodayLanguagePracticeSection(view: view, language: language)
    case .sourceChange:
      if let message = view.sourceChange {
        TodaySourceChangeSection(message: message)
      }
    case .exam:
      if let exam = view.exam {
        TodayExamMomentSection(moment: exam, checked: $examChecklist)
      }
    case .examChoice:
      TodayExamChoiceSection(
        goalID: view.goal.id, choice: view.examChoice, editor: $examChoice,
        draft: $examChoiceDraft)
    case .focusTest:
      TodayFocusTestSection(
        goalID: view.goal.id, offer: view.focusTest, dismissal: focusTestDismissal,
        onAnswer: holdShownNotice)
    case .suggestedGoal:
      if let suggestion = view.suggestedGoal {
        SuggestedGoalSection(suggestion: suggestion, answer: suggestedGoalAnswer)
      }
    case .uploadRequest:
      if let request = answeredUpload?.request ?? view.uploadRequest {
        TodayUploadRequestSection(
          request: request, answer: answeredUpload, composer: uploadComposer,
          dismissal: uploadDismissal
        ) { source in
          holdShownNotice()
          answeredUpload = AnsweredUpload(request: request, source: source)
        } onRead: { status in
          answeredUpload?.source.readStatus = status
        }
      }
    case nil:
      EmptyView()
    }
  }

  /// Beside the day, the notice leads the day instead; under it, a notice that is a row leads these
  /// rows, as main's `TodayStatusRows` does.
  private func aside(leadsNotice: Bool) -> some View {
    TodayStatusSection(
      view: view, disclosures: $disclosures, busy: busy, failed: failed, openMission: openMission
    ) {
      if leadsNotice, noticeIsRow {
        noticeRow
      }
    }
  }

  private var noticeIsRow: Bool {
    switch shownNotice ?? view.notice {
    case .rebuild:
      view.rebuild != nil
    case .planChange:
      store.shownPlanChange(in: view).map(TodayPlanChangeSection.isRow) ?? false
    default:
      false
    }
  }

  @ViewBuilder
  private var noticeRow: some View {
    switch shownNotice ?? view.notice {
    case .rebuild:
      if let rebuild = view.rebuild {
        TodayRebuildRow(goalID: view.goal.id, rebuild: rebuild, retry: rebuildRetry)
      }
    case .planChange:
      planChange(grouped: true)
    default:
      EmptyView()
    }
  }

  /// One line under the title at most, and only what changes today: a normal day has none. A
  /// return after days away has none either, so the plan's state waits for the learner to start.
  private var dayLine: Text? {
    if view.isWelcomeBack {
      return nil
    }

    if view.lacksTime {
      return Text(
        "Let's fit your plan to the time left.", tableName: "Today",
        comment:
          "Above Today, when the plan has more lessons than days left. Followed by a link that opens the plan to change it."
      )
    }

    if let exam = view.exam, exam.stage == .finalStretch, let days = view.goal.daysLeft, days > 0 {
      return view.goal.dateEstimated
        ? Text(
          "\(exam.examName) in ~\(days) days", tableName: "Today",
          comment:
            "Under Today's title in an exam's last weeks: the exam's name, like ENEM, and about how many days until its likely date"
        )
        : Text(
          "\(exam.examName) in \(days) days", tableName: "Today",
          comment:
            "Under Today's title in an exam's last weeks: the exam's name, like ENEM, and the days until it"
        )
    }

    return nil
  }

  private func open(_ block: StudyBlock, next: Bool) {
    if view.session.waitsForStart(block) {
      showIntro(of: block)
      return
    }

    let tap: Tap = next ? .main : .block(block.position)

    run(tap) {
      await store.open(block, as: next ? .next : .block, in: view)
    }
  }

  private func setSkipped(_ block: StudyBlock) {
    guard
      let request = StudySkipRequest(
        block, on: view.session, goalID: view.goal.id, timeZone: TimeZone.current.identifier)
    else { return }

    perform(.skip(block.position)) {
      switch await store.setBlockSkipped(request) {
      case .done(let result):
        if !Task.isCancelled { request.track(result, surface: .today) }
        return .done(())
      case .failed(let error): return .failed(error)
      case .obsolete: return .obsolete
      }
    }
  }

  private func openMission(_ block: StudyBlock) {
    if view.session.waitsForStart(block) {
      showIntro(of: block)
      return
    }

    run(.mission(block.position)) {
      await store.open(block, as: .mission, in: view)
    }
  }

  private func showIntro(of block: StudyBlock) {
    guard busy == nil else {
      return
    }

    tapTask.outcome = nil
    router.showIntro(of: block)
  }

  /// A tap whose screen went (another day, another tab, a task over it) or whose learner left is
  /// cancelled: it opens nothing and says nothing.
  private func run(_ tap: Tap, _ action: @escaping () async -> MutationResult<StudyDestination>) {
    guard busy == nil else {
      return
    }

    busy = tap
    tapTask.run {
      let result = await action()
      busy = nil
      guard !Task.isCancelled else { return nil }
      switch result {
      case .done(let destination): router.openStudy(destination)
      case .failed: return tap
      case .obsolete: break
      }
      return nil
    }
  }

  private func perform(_ tap: Tap, _ action: @escaping () async -> MutationResult<Void>) {
    guard busy == nil else { return }
    busy = tap
    tapTask.run {
      let result = await action()
      busy = nil
      guard !Task.isCancelled else { return nil }
      if case .failed = result { return tap }
      return nil
    }
  }

  private func refreshAtDayEnd() async {
    let end = Date(timeIntervalSince1970: Double(view.session.dayEndsAt) / 1_000)

    do {
      try await Task.sleep(for: .seconds(max(1, end.timeIntervalSinceNow)))
    } catch {
      return
    }

    await store.today.refresh()
  }

  /// The API names no run for a day's outlines (one can wait for its course before any run starts),
  /// so Today reads the day again as main's `usePoll` does: through the learner's 15-minute ask for
  /// lessons plus one read, again from each read that changes the day, then it offers to get them.
  /// Not while a task covers Today.
  private func rereadWhileOutlining() async {
    writingStalled = false

    guard view.isAwaitingOutlines, !isCovered else {
      return
    }

    let deadline = ContinuousClock.now + .seconds(905)

    while ContinuousClock.now < deadline {
      do {
        try await Task.sleep(for: .seconds(5))
      } catch {
        return
      }

      await store.today.refresh()
    }

    writingStalled = true
  }

  private var lessonsReturnAt: Date? {
    guard case .usedUp(_, let availableAt?) = view.allowance?.shown("lessonStart")?.limit else {
      return nil
    }

    return availableAt
  }

  /// At the cap, Today reads the day again once when the next free lesson comes back, so the limit's
  /// row, the lesson's lock and Continue change together. A read that still names the same moment
  /// doesn't ask again.
  private func rereadWhenLessonsReturn() async {
    guard let returnsAt = lessonsReturnAt, rereadForLessonsAt != returnsAt else {
      return
    }

    do {
      try await Task.sleep(for: .seconds(max(0, returnsAt.timeIntervalSinceNow)))
    } catch {
      return
    }

    rereadForLessonsAt = returnsAt
    await store.today.refresh()
  }

  private var settledNotice: TodayView.Notice? {
    if store.today.isRefreshing {
      return nil
    }

    if case .loading = store.today.freshState {
      return nil
    }

    return view.notice
  }

  /// Answering the stored day's notice before the newer read lands holds it, so its result stays.
  private func holdShownNotice() {
    if shownNotice == nil {
      shownNotice = view.notice
      countNotice()
    }
  }

  /// Main reads Today afresh on each visit (back from a lesson or another tab): what the learner
  /// answered stays only while they're here.
  private func startVisit() {
    shownNotice = settledNotice
    disclosures.showsDone = false
    disclosures.showsMore = false
    examChoice = nil
    examChoiceDraft = []
    tapTask.outcome = nil
    answeredUpload = nil
    answeredInsight = nil
    insightAnswers = [:]
    repricedInsights = [:]
    store.dropAnsweredPlanChange()
    UsageAnalytics.track(.todayViewed)
    countNotice()
  }

  /// Once a visit, as main's notices count when they mount: folding redraws the panes, not the visit.
  private func countNotice() {
    switch shownNotice {
    case .insight:
      if let insight = view.insight.flatMap(AnalyticsEvent.Insight.init) {
        UsageAnalytics.track(.insightShown(insight))
      }
    default:
      break
    }
  }
}

extension AppRouter {
  /// Nothing opens when it couldn't, or once the learner moved on, which comes back `obsolete` so
  /// nothing says it failed.
  static func openingTodayBlocks(today: TodayStore) -> BlockOpener {
    { blockID, router in
      let shown = router.shown
      let result = await today.open(blockID: blockID)

      guard shown == router.shown else {
        return .obsolete
      }

      if case .done(let destination) = result {
        router.openStudy(destination)
      }

      return result
    }
  }

  /// Opens nothing on the server: the intro's Start does.
  func showIntro(of block: StudyBlock) {
    playback.show(blockID: block.id)
    openStudy(.session)
  }

  /// Anything but a question block opens its own screen over the session, so closing it goes on with
  /// the day; a question block plays in the session, which comes to the front. `changed` opens
  /// nothing: the screen the learner tapped on reads again.
  func openStudy(_ destination: StudyDestination) {
    switch destination {
    case .blockStory(let block):
      playback.show(readback: block)
    case .questionBlock(let blockID):
      playback.play(blockID: blockID)
    case .mindMapReview:
      playback.show(blockID: nil)
    case .today:
      return showRoot(of: .today)
    case .changed:
      return
    default:
      break
    }

    guard let step = destination.step else {
      return open(.session)
    }

    if tasks.contains(.session) {
      open(step)
    } else {
      open(step, over: .session)
    }
  }
}

extension StudyDestination {
  /// Nil for what the session shows itself.
  fileprivate var step: AppRoute? {
    switch self {
    case .challenge(let planItemID, let sessionID, let blockID):
      .challenge(planItemId: planItemID, sessionId: sessionID, blockId: blockID)
    case .checkpoint(let blockID, let sessionID):
      .checkpoint(blockId: blockID, sessionId: sessionID)
    case .essay(let blockID, let start):
      .essay(blockId: blockID, start: start)
    case .instantLesson(let lessonID, let sessionID, let opening):
      .lesson(lessonId: lessonID, sessionId: sessionID, opening: opening, activated: true)
    case .lesson(let lessonID, let sessionID, let blockID):
      .lesson(lessonId: lessonID, sessionId: sessionID, blockId: blockID)
    case .mindMapReview(let review):
      .mindMapReview(review)
    case .mock(let blockID, let sessionID):
      .mock(blockId: blockID, sessionId: sessionID)
    case .mistakesPractice(let blockID):
      .mistakePractice(.block(blockID))
    case .pattern(let patternID, let sessionID, let blockID):
      .pattern(patternId: patternID, inDay: true, sessionId: sessionID, blockId: blockID)
    case .blockStory, .questionBlock, .session, .lessonWait, .today, .changed:
      nil
    }
  }
}

/// A language goal's day reads its practice beside it.
private struct LanguageTodayLoading: ViewModifier {
  @Environment(TodayStore.self) private var store

  let goal: TodayView.Goal

  func body(content: Content) -> some View {
    if goal.kind == .language {
      content.loads(store.languageToday(goalID: goal.id), refreshable: false)
    } else {
      content
    }
  }
}

private struct TodayActionBar: ViewModifier {
  let action: TodaySessionAction
  let offers: Bool

  func body(content: Content) -> some View {
    content.bottomBar(note: action.failure.map { BarNote($0) }) {
      if offers {
        action
      }
    }
  }
}

extension TodayView {
  /// Main's `useWelcomeBack`: a return after days away, until the learner starts.
  var isWelcomeBack: Bool {
    let state = session.state

    return session.freshStart == .welcomeBack && !studiedToday && !session.isStarted
      && state != .ahead && state != .rest
  }

  /// Main's `useIsDayOff`: a day the plan has no study, while its date hasn't passed.
  var isDayOff: Bool {
    !isPastDate
      && (session.state == .rest || (session.state == .done && session.minutes.dailyGoal == 0))
  }

  /// The plan has more lessons than its days can hold.
  var lacksTime: Bool {
    progress?.status?.kind == "needsAdjusting"
  }
}

/// Main's day time on a day kept short for a mock exam: why opens from the time itself.
private struct ShorterDayTime: View {
  @Environment(AppRouter.self) private var router
  let time: String
  let mockDay: String
  let itemId: String?
  let today: String

  @State private var willSchedule = false
  @State private var isExplaining = false

  var body: some View {
    Button {
      isExplaining = true
    } label: {
      // One line under the whole readout: an underline follows each run's size.
      BigQuantity(time)
        .padding(.bottom, 4)
        .overlay(alignment: .bottom) {
          DottedRule()
            .stroke(style: StrokeStyle(lineWidth: 1.5, lineCap: .round, dash: [0, 4]))
            .frame(height: 1.5)
        }
    }
    .buttonStyle(.plain)
    .popover(isPresented: $isExplaining) {
      VStack(alignment: .leading, spacing: 4) {
        Text(
          "A shorter day", tableName: "Today", comment: "Title of the note on why today is short"
        )
        .typeStyle(.body.weight(.semibold))

        Text(
          "Your plan keeps time for the mock exam on \(mockDay).", tableName: "Today",
          comment: "Why today is short; the argument is the mock exam's date, like 'May 5'"
        )
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
        if let itemId {
          MockScheduleLink(planItemId: itemId, today: today) {
            willSchedule = true
            isExplaining = false
          }
        }
      }
      .onDisappear {
        if willSchedule, let itemId {
          willSchedule = false
          router.present(.mockSchedule(planItemId: itemId, today: today))
        }
      }
      .padding()
      .frame(idealWidth: 280)
      .presentationCompactAdaptation(.popover)
    }
  }
}

/// The day's parts in its list. The same ids in either order, so a part keeps its identity, and its
/// open sheet, as the aside's pane comes and goes.
private enum TodayPart: Hashable {
  case header
  case notice
  case day
  case rest

  /// A notice asks for a decision, so it leads the day where the day has room beside it.
  static func order(isBeside: Bool) -> [TodayPart] {
    isBeside ? [.header, .notice, .day] : [.header, .day, .notice, .rest]
  }
}

private struct DottedRule: Shape {
  func path(in rect: CGRect) -> Path {
    Path { path in
      path.move(to: CGPoint(x: rect.minX, y: rect.midY))
      path.addLine(to: CGPoint(x: rect.maxX, y: rect.midY))
    }
  }
}
