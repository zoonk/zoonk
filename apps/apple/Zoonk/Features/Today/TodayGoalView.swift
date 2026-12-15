import SwiftUI

struct TodayGoalView: View {
  @Environment(\.isCoveredByTask) private var isCovered
  @Environment(\.lessonPlayer) private var lessonPlayer
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(TodayStore.self) private var store
  @Environment(PlanStore.self) private var plans

  let view: TodayView

  enum Tap: Equatable {
    case keepGoing
    case main
    case mission(StudyMission.Kind)
    case prepare
    case skip
    case stop(String)
  }

  @State private var busy: Tap?
  @State private var tapTask = VisitRequest<Tap>()
  @State private var examOver = ExamOverSave()
  @State private var disclosures = TodayDisclosures()
  @State private var writingStalled = false
  /// The notice Today opened with stays while the learner is here, so answering it shows what the
  /// answer did; the next waits for the next visit. Today opens on its first settled read, not on
  /// the stored one shown while a newer read loads.
  @State private var shownNotice: TodayView.Notice?
  @State private var focusTestDismissal = VisitRequest<Bool>()
  @State private var rebuildRetry = VisitRequest<Bool>()
  @State private var examChecklist: Set<ExamView.ChecklistItem> = []
  @State private var examChoice: PlanEditor?
  @State private var examChoiceDraft: [String] = []
  @State private var answeredUpload: AnsweredUpload?
  @State private var uploadDismissal = VisitRequest<Bool>()
  /// Today stops carrying an insight once it's answered, so its card keeps it to show the answer.
  @State private var answeredInsight: MemoryInsight?
  @State private var answeredInsightIDs: Set<String> = []
  @State private var insightAnswer = VisitRequest<InsightAnswer>()
  @State private var uploadComposer = MaterialComposer(capacity: 1)
  @State private var rereadForLessonsAt: Date?

  private var failed: Tap? { tapTask.outcome }

  var body: some View {
    // Today's list keeps its sections as the aside comes and goes beside it, so a card's open sheet
    // and what was done in it stay through a rotation, a resize or a fold.
    PaneBeside(paneEdge: .trailing, primaryShare: 0.55) {
      ZoonkList {
        UnfinishedGoalSection()
        status(leadsNotice: false)
        TodayPracticeSection(goalID: view.goal.id, language: language, mockIsNext: mockIsNext)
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
          case .next: next
          case .rest: rest
          }
        }
      }
      .bottomBar(note: barNote) { actions }
    }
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
    .modifier(LanguageTodayLoading(goal: view.goal))
    .environment(
      \.barHoldsMainAction,
      asksAfterExam || TodayActions.hasMainAction(next: view.next, isWriting: isPreparing)
    )
    .loads(isAfterExam ? [plans.plan(goalId: view.goal.id)] : [], refreshable: false)
    .task(id: isCovered ? [] : view.writtenLessonIDs) {
      guard !isCovered, let lessonPlayer else { return }
      await withTaskGroup(of: Void.self) { group in
        for id in view.writtenLessonIDs {
          let lesson = lessonPlayer.lesson(id: id)
          if case .notGenerated = lesson.value {
            group.addTask { await lesson.refresh() }
          } else {
            group.addTask { await lesson.load() }
          }
        }
      }
    }
    .task(id: isCovered ? [] : view.writingLessonIDs) {
      await store.followWriting(lessonIDs: isCovered ? [] : view.writingLessonIDs)
    }
    .task(id: view.next.isWriting && !isCovered) {
      await rereadWhilePreparing()
    }
    .task(id: view.dayEndsAt) {
      await rereadTomorrow()
    }
    .task(id: lessonsReturnAt) {
      await rereadWhenLessonsReturn()
    }
    .task(id: view.rebuild) {
      if view.rebuild == .preparing {
        await store.followRebuild(goalID: view.goal.id)
      }
    }
    .onChange(of: view.rebuild != .failed && rebuildRetry.outcome != nil) { _, acknowledged in
      if acknowledged { rebuildRetry.outcome = nil }
    }
    .onDisappear {
      tapTask.leave()
      examOver.leave()
      examChoice?.cancel()
      focusTestDismissal.leave()
      rebuildRetry.leave()
      insightAnswer.leave()
      uploadDismissal.leave()
      uploadComposer.leave()
    }
  }

  private var header: some View {
    Section {
      PageHeader(
        LocalizedStringResource("Today", table: "Today", comment: "Today tab's title"),
        supporting: examLine)
    }
    .sectionSpacing(0)
  }

  @ViewBuilder
  private var next: some View {
    switch view.next {
    case .set(let next):
      TodaySetSection(
        next: next, goalID: view.goal.id, missions: view.missions, busy: busy, failed: failed
      ) { stop in
        start(stop, as: .stop(stop.key))
      }
    case .preparing:
      TodayNextWait(isWriting: isPreparing)
    case .finished(let offer, _):
      TodayFinished(offer: offer)
    }
  }

  @ViewBuilder
  private var rest: some View {
    UnfinishedGoalSection()
    status(leadsNotice: true)
    TodayPracticeSection(goalID: view.goal.id, language: language, mockIsNext: mockIsNext)
  }

  /// Beside the set, the notice leads it instead; under it, a notice that is a row leads these rows,
  /// as main's `TodayStatusRows` does.
  private func status(leadsNotice: Bool) -> some View {
    TodayStatusSection(
      view: view, disclosures: $disclosures, busy: busy, failed: failed,
      uploadDismissed: uploadDismissal.outcome == true, openMission: openMission
    ) {
      if leadsNotice, noticeIsRow, let rebuild = view.rebuild {
        TodayRebuildRow(goalID: view.goal.id, rebuild: rebuild, retry: rebuildRetry)
      }
    }
  }

  @ViewBuilder
  private var actions: some View {
    if asksAfterExam {
      ExamOverButtons(
        pressed: examOver.pressed, archive: { answerAfterExam(.archive) },
        keepStudying: { answerAfterExam(.keepStudying) })
    } else {
      TodayActions(next: view.next, isWriting: isPreparing, busy: busy, tap: act)
    }
  }

  private var barNote: BarNote? {
    if asksAfterExam {
      return examOver.request.outcome == true ? BarNote(SuggestionSaveError.message) : nil
    }

    switch failed {
    case .main:
      return BarNote(
        LocalizedStringResource(
          "We couldn't open the next step. Try again.", table: "Today",
          comment: "Opening the day's next step failed"))
    case .keepGoing, .prepare, .skip:
      return BarNote(SuggestionSaveError.message)
    case .mission, .stop, nil:
      return nil
    }
  }

  /// The exam's last 30 days, the one line Today's title ever has. Its eve and its day have a notice
  /// of their own, which says the day.
  private var examLine: Text? {
    guard let exam = view.next.exam, exam.daysLeft >= 2 else {
      return nil
    }

    return exam.estimated
      ? Text(
        "\(exam.name) in ~\(exam.daysLeft) days", tableName: "Today",
        comment:
          "Under Today's title in an exam's last weeks: the exam's name, like ENEM, and about how many days until its likely date"
      )
      : Text(
        "\(exam.name) in \(exam.daysLeft) days", tableName: "Today",
        comment:
          "Under Today's title in an exam's last weeks: the exam's name, like ENEM, and the days until it"
      )
  }

  /// A mock as the next stop is the tile above, so "Take a mock exam" doesn't say it twice.
  private var mockIsNext: Bool {
    if case .set(let next) = view.next { next.next?.kind == .mock } else { false }
  }

  private var isFinished: Bool {
    if case .finished = view.next { true } else { false }
  }

  private var isPreparing: Bool {
    view.next.isWriting && !writingStalled
  }

  private var isAfterExam: Bool { view.exam?.stage == .afterExam }

  private var asksAfterExam: Bool {
    isAfterExam && !isFinished
      && plans.plan(goalId: view.goal.id).value?.plan.keepsStudying == false
  }

  private var language: LanguageTodayView? {
    view.goal.kind == .language ? store.languageToday(goalID: view.goal.id).value : nil
  }

  private var noticeIsRow: Bool {
    (shownNotice ?? view.notice) == .rebuild && view.rebuild != nil
  }

  @ViewBuilder
  private var notice: some View {
    switch shownNotice ?? view.notice {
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
            insight: insight,
            answered: Binding(
              get: { answeredInsightIDs.contains(insight.id) },
              set: { _ in answeredInsightIDs.insert(insight.id) }),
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
    case .uploadRequest:
      if let request = answeredUpload?.request ?? view.uploadRequest {
        TodayUploadRequestSection(
          request: request, answer: answeredUpload, composer: uploadComposer,
          besideMainAction: asksAfterExam
            || TodayActions.hasMainAction(next: view.next, isWriting: isPreparing),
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

  private func act(_ tap: Tap) {
    switch tap {
    case .keepGoing:
      guard case .finished(let offer?, _) = view.next else { return }
      save(tap) { await offer.accept(plans: plans, learner: learner) }
    case .main:
      if case .set(let next) = view.next, let stop = next.next { start(stop, as: tap) }
    case .prepare:
      save(tap) {
        if case .failed = await store.prepareNext(goalID: view.goal.id) { false } else { true }
      }
    case .skip:
      skip()
    case .mission, .stop:
      break
    }
  }

  private func start(_ stop: GoalStop, as tap: Tap) {
    guard case .set(let next) = view.next else { return }

    // Past the free lessons, the stop's own screen says so, with no request to be refused.
    if stop.hold != nil {
      tapTask.outcome = nil
      router.openStudy(.upNext(StopPlace(goalID: view.goal.id, stopKey: stop.key)))
      return
    }

    let request = StopRequest(stop, in: next, goalID: view.goal.id)

    // Main links a written lesson: it opens at once, and its stop starts with its run.
    if let lessonID = view.writtenLessonID(for: stop) {
      tapTask.outcome = nil
      router.openLesson(lessonID, startingStop: request)
      return
    }

    // Read while the start is on its way, so the lesson opens on its first screen.
    if let lessonID = stop.lessonId, let lesson = lessonPlayer?.lesson(id: lessonID) {
      Task { await lesson.load() }
    }

    start(request, as: tap)
  }

  /// A tap whose screen went (another tab, a task over it) or whose learner left is cancelled: it
  /// opens nothing and says nothing.
  private func start(_ request: StopRequest, as tap: Tap) {
    guard busy == nil else { return }

    busy = tap
    tapTask.run {
      let result = await store.start(request)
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

  private func skip() {
    guard busy == nil, case .set(let next) = view.next, let stop = next.next else { return }

    let request = StopRequest(stop, in: next, goalID: view.goal.id)
    busy = .skip
    tapTask.run {
      let result = await store.skip(request)
      busy = nil
      guard !Task.isCancelled else { return nil }

      switch result {
      case .done(let skip):
        if skip.skipped {
          UsageAnalytics.track(.studyBlockSkipped(kind: stop.kind.blockKind, surface: .today))
        }

        if let story = skip.story {
          router.tell(story, goalID: request.goalID, next: skip.next)
        }
      case .failed: return .skip
      case .obsolete: break
      }

      return nil
    }
  }

  private func save(_ tap: Tap, _ write: @escaping () async -> Bool) {
    guard busy == nil else { return }

    busy = tap
    tapTask.run {
      let saved = await write()
      busy = nil
      return saved ? nil : tap
    }
  }

  private func answerAfterExam(_ answer: ExamOverButtons.Answer) {
    examOver.save(answer, goalId: view.goal.id, store: plans, router: router)
  }

  private func openMission(_ mission: StudyMission) {
    guard let opens = mission.opens else { return }

    guard let request = opens.stop else {
      router.open(opens, goalID: view.goal.id)
      return
    }

    if case .set(let next) = view.next,
      let stop = next.stops.first(where: {
        StopRequest($0, in: next, goalID: view.goal.id) == request
      })
    {
      start(stop, as: .mission(mission.kind))
    } else {
      start(request, as: .mission(mission.kind))
    }
  }

  /// The API names no run for the next lessons' outlines (one can wait for its course before any run
  /// starts), so Today is read again as main's `usePoll` does: through the learner's 15-minute ask
  /// plus one read, then it offers to get them. Not while a task covers Today.
  private func rereadWhilePreparing() async {
    writingStalled = false

    guard view.next.isWriting, !isCovered else {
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

  /// The review, the missions and the week belong to the learner's day, so Today is read again as
  /// the next one starts.
  private func rereadTomorrow() async {
    let calendar = Calendar.current

    guard
      let midnight = view.dayEndsAt.map(dateFromEpochMilliseconds)
        ?? calendar.nextDate(
          after: .now, matching: DateComponents(hour: 0, minute: 0), matchingPolicy: .nextTime),
      (try? await Task.sleep(for: .seconds(max(0, midnight.timeIntervalSinceNow + 1)))) != nil
    else { return }

    await store.today.refresh()
  }

  private var lessonsReturnAt: Date? {
    guard case .usedUp(_, let availableAt?) = view.allowance?.shown("lessonStart")?.limit else {
      return nil
    }

    return availableAt
  }

  /// At the cap, Today is read again once when the next free lesson comes back, so the limit's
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

  /// Answering the stored read's notice before the newer read lands holds it, so its result stays.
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
    examChoice = nil
    examChoiceDraft = []
    tapTask.outcome = nil
    answeredUpload = nil
    answeredInsight = nil
    answeredInsightIDs = []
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

/// Today's parts in its list. The same ids in either order, so a part keeps its identity, and its
/// open sheet, as the aside's pane comes and goes.
private enum TodayPart: Hashable {
  case header
  case notice
  case next
  case rest

  /// A notice asks for a decision, so it leads the set where the set has room beside it.
  static func order(isBeside: Bool) -> [TodayPart] {
    isBeside ? [.header, .notice, .next] : [.header, .next, .notice, .rest]
  }
}
