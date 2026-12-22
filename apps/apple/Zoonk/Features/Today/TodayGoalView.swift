import SwiftUI

struct TodayGoalView: View {
  @Environment(\.isCoveredByTask) private var isCovered
  @Environment(\.lessonPlayer) private var lessonPlayer
  @Environment(BrandsStore.self) private var brands
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(TodayStore.self) private var store
  @Environment(PlanStore.self) private var plans
  @Environment(GoalSwitch.self) private var goalSwitch
  @Environment(OnboardingMissionsStore.self) private var onboardingMissions

  let view: TodayView

  enum Tap: Equatable {
    case keepGoing
    case main
    case mission(StudyMission.Kind)
    case practiceInstead
    case prepare
    case skip
    case stop(String)
  }

  @State private var busy: Tap?
  @State private var tapTask = VisitRequest<Tap>()
  @State private var examOver = ExamOverSave()
  @State private var sheet: TodaySheet?
  @State private var afterSheet: TodayAfterSheet?
  /// The notice Today opened with stays while the learner is here, so answering it shows what the
  /// answer did; the next waits for the next visit or day. Today opens on its first settled read, not on
  /// the stored one shown while a newer read loads.
  @State private var shownNotice: TodayView.Notice?
  @State private var focusTestDismissal = VisitRequest<Bool>()
  /// Today stops carrying the Focus test once Not now saves, so its answer keeps it while it's sent.
  @State private var dismissedFocusTest: FocusTestSummary.Size?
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
  @State private var undoSkip = VisitRequest<Bool>()

  private var failed: Tap? { tapTask.outcome }

  var body: some View {
    PaneBeside(primaryShare: 0.55) {
      ZoonkList {
        header
        companyNotice
        next
        news
      }
      .bottomBar(note: barNote) { actions }
    } content: { isBeside in
      ZoonkList {
        if !isBeside {
          header
          companyNotice
          next
          news
        }
        notice
        UnfinishedGoalSection()
        status(isBeside: isBeside)
        TodayPracticeSection(goalID: view.goal.id, language: language, mockIsNext: mockIsNext)
      }
      .bottomBar(note: isBeside ? nil : barNote) {
        if !isBeside { actions }
      }
    }
    .sheet(item: $sheet, onDismiss: finishSheet, content: sheetContent)
    .onChange(of: sheet.map(canShow) == false) { _, isGone in
      if isGone { sheet = nil }
    }
    .onAppear(perform: startVisit)
    .onChange(of: isCovered) {
      if !isCovered {
        startVisit()
      }
    }
    .onChange(of: view.week.today) {
      shownNotice = settledNotice
      countNotice()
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
      view.examOver || TodayActions.hasMainAction(next: view.next)
    )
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
    .task(id: view.next.isWriting && !isCovered ? view.goal.id : nil) {
      if view.next.isWriting, !isCovered {
        await store.followOutline(goalID: view.goal.id)
      }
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
    .onChange(of: view.rebuild?.isStopped != true && rebuildRetry.outcome != nil) {
      _, acknowledged in
      if acknowledged { rebuildRetry.outcome = nil }
    }
    .onVisitEnd {
      tapTask.leave()
      examOver.leave()
      examChoice?.cancel()
      focusTestDismissal.leave()
      rebuildRetry.leave()
      insightAnswer.leave()
      uploadDismissal.leave()
      undoSkip.leave()
    }
    // Files on their way keep going under a lesson.
    .onDisappear { uploadComposer.leave() }
  }

  private var header: some View {
    TodayTitle(supporting: view.examOver ? examOverLine : examLine)
  }

  @ViewBuilder
  private var next: some View {
    if let mock = view.next.datedMock {
      ownStop(mock)
    }

    if let stage = view.next.stage, stage.lessonsTotal > 0 {
      TodayPathStageSection(stage: stage, share: lessonShare)
    }

    // The stage's mistakes come before its block, or before the wait for its lessons.
    if let mistakes = view.next.mistakes {
      ownStop(mistakes)
    }

    // A dated mock takes the place of the wait for lessons and of the finished plan.
    switch view.next {
    case .study(let next):
      TodaySetSection(
        next: next, goalID: view.goal.id, missions: view.missions, busy: busy, failed: failed
      ) { stop in
        start(stop, as: .stop(stop.key))
      }
    case .preparing(_, _, _, nil, _):
      TodayNextWait(isWriting: view.next.isWriting)
    case .finished(let next, _) where next.datedMock == nil:
      TodayFinished(next: next, busy: busy, failed: failed) { stop in
        start(stop, as: .stop(stop.key))
      }
    case .finished, .preparing:
      EmptyView()
    }
  }

  /// Until the company pays for this goal's lessons again, they're on the learner's own plan.
  @ViewBuilder
  private var companyNotice: some View {
    if let company = learner.summary.value?.goals.first(where: { $0.id == view.goal.id })?.company,
      let backAt = company.lessonsBackAt
    {
      Section {
        CompanyLessonsNotice(company: company.brand, backAt: backAt)
      }
    }
  }

  /// Under the block, something new from a followed brand, which is never next.
  @ViewBuilder
  private var news: some View {
    if let followed = brands.news.value {
      Section {
        FollowedBrandRow(followed: followed)
      }
    }
  }

  private func ownStop(_ stop: GoalStop) -> some View {
    TodayOwnStopSection(
      stop: stop, isNext: view.next.upNext?.key == stop.key, goalID: view.goal.id,
      missions: view.missions, busy: busy, failed: failed
    ) { stop in
      start(stop, as: .stop(stop.key))
    }
  }

  /// How far the learner got in the lesson that comes next.
  private var lessonShare: Double {
    guard case .study(let next) = view.next, let stop = next.next, stop.kind == .lesson else {
      return 0
    }

    return stop.answeredShare
  }

  private func status(isBeside: Bool) -> some View {
    TodayStatusSection(
      view: view, busy: busy, failed: failed,
      uploadDismissed: uploadDismissal.outcome == true, isBeside: isBeside,
      open: open, openMission: openMission
    ) {
      if noticeIsRow, let rebuild = view.rebuild {
        TodayRebuildRow(goalID: view.goal.id, rebuild: rebuild, retry: rebuildRetry)
      }
    }
  }

  @ViewBuilder
  private var actions: some View {
    if view.examOver {
      ExamOverButtons(
        pressed: examOver.pressed, archive: { answerAfterExam(.archive) },
        keepStudying: { answerAfterExam(.keepStudying) })
    } else {
      TodayActions(next: view.next, busy: busy, tap: act)
    }
  }

  private var barNote: BarNote? {
    if view.examOver {
      return examOver.request.outcome == true ? BarNote(SuggestionSaveError.message) : nil
    }

    switch failed {
    case .main, .practiceInstead:
      return BarNote(
        LocalizedStringResource(
          "We couldn’t open the next step. Try again.", table: "Today",
          comment: "Opening the day's next step failed"))
    case .keepGoing, .prepare, .skip:
      return BarNote(SuggestionSaveError.message)
    case .mission, .stop, nil:
      return SkipUndo.note(today: store, plans: plans, undo: undoSkip)
    }
  }

  /// After the exam, why the bar offers to keep studying or archive the goal.
  private var examOverLine: Text {
    Text(
      "Your exam is over.", tableName: "Today",
      comment: "Under Today's title once the exam's day passed, over the bar's two answers")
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
    view.next.upNext?.kind == .mock
  }

  private var language: LanguageTodayView? {
    view.goal.kind == .language ? store.languageToday(goalID: view.goal.id).value : nil
  }

  private var noticeIsRow: Bool {
    (shownNotice ?? view.notice) == .rebuild && view.rebuild != nil
  }

  private var uploadRequest: TodayView.UploadRequest? {
    answeredUpload?.request ?? view.uploadRequest
  }

  private var focusTestOffer: FocusTestSummary.Size? {
    view.focusTest ?? (focusTestDismissal.isRunning ? dismissedFocusTest : nil)
  }

  @ViewBuilder
  private func sheetContent(_ sheet: TodaySheet) -> some View {
    switch sheet {
    case .examChoice:
      if let choice = view.examChoice {
        TodayExamChoiceSheet(
          choice: choice, editor: examChoice, draft: $examChoiceDraft, pick: pickExamOptions)
      }
    case .examMoment:
      if let exam = view.exam {
        TodayExamMomentSheet(moment: exam, checked: $examChecklist, openExam: openExam)
      }
    case .focusTest:
      if let focusTestOffer {
        TodayFocusTestSheet(
          offer: focusTestOffer, dismissal: focusTestDismissal, start: startFocusTest,
          dismiss: dismissFocusTest)
      }
    case .limit:
      if let shown = view.allowance?.shown("lessonStart") {
        TodayLimitSheet(allowance: shown.allowance, limit: shown.limit) {
          close(then: .subscribe)
        }
      }
    case .missions:
      if let missions = view.onboardingMissions, !missions.areOver {
        OnboardingMissionsSheet(
          missions: missions,
          open: { step in
            if let opens = step.opens { close(then: .onboardingStep(opens)) }
          },
          skip: { await onboardingMissions.skip($0) },
          restore: { await onboardingMissions.restore($0) })
      } else {
        MissionsSheet(
          missions: view.missions, busy: mission(busy), startsEnabled: busy == nil,
          failed: mission(failed)
        ) {
          close(then: .mission($0))
        }
      }
    case .upload:
      if let uploadRequest {
        TodayUploadRequestSheet(
          request: uploadRequest, answer: answeredUpload, composer: uploadComposer,
          dismissal: uploadDismissal, onAnswered: { answerUpload(uploadRequest, with: $0) })
      }
    case .week:
      TodayWeekSheet(week: view.week) {
        close(then: .open(.logbook))
      }
    }
  }

  /// Whether Today still has what the sheet holds: an answer or a newer read can take it away.
  private func canShow(_ sheet: TodaySheet) -> Bool {
    let notice = shownNotice ?? view.notice

    switch sheet {
    case .examChoice:
      if case .applied = examChoice?.latest { return false }
      return notice == .examChoice && view.examChoice != nil
    case .examMoment:
      return notice == .exam && view.exam != nil
    case .focusTest:
      return notice == .focusTest && focusTestDismissal.outcome != true && focusTestOffer != nil
    case .limit:
      return view.allowance?.shown("lessonStart") != nil
    case .missions:
      if let missions = view.onboardingMissions, !missions.areOver { return true }
      return !view.dailyMissionsTomorrow && !view.missions.isEmpty
    case .upload:
      return notice == .uploadRequest && uploadRequest != nil
        && uploadDismissal.outcome != true && answeredUpload?.isUnreadable != false
    case .week:
      return true
    }
  }

  private func open(_ sheet: TodaySheet) {
    self.sheet = sheet
  }

  private func close(then next: TodayAfterSheet) {
    afterSheet = next
    sheet = nil
  }

  private func finishSheet() {
    guard let after = afterSheet else { return }

    afterSheet = nil

    switch after {
    case .mission(let mission):
      openMission(mission)
    case .onboardingStep(let opens):
      if let stop = opens.stop {
        openStop(stop)
      } else {
        router.open(opens, learner: learner, goalSwitch: goalSwitch)
      }
    case .open(let route):
      router.open(route)
    case .subscribe:
      router.present(.subscription)
    }
  }

  private func mission(_ tap: Tap?) -> StudyMission.Kind? {
    if case .mission(let kind) = tap { kind } else { nil }
  }

  private func openExam() {
    sheet = nil
    router.open(.exam())
  }

  private func startFocusTest() {
    sheet = nil
    router.open(.focusTest(goalId: view.goal.id, startsTest: true))
  }

  private func dismissFocusTest() {
    guard !focusTestDismissal.isRunning else { return }

    holdShownNotice()
    dismissedFocusTest = view.focusTest

    focusTestDismissal.run { [plans, goalID = view.goal.id] in
      switch await plans.updateFocusTest(
        goalId: goalID, FocusTestControls(suggestion: .dismissed))
      {
      case .done: true
      case .failed: false
      case .obsolete: nil
      }
    }
  }

  private func pickExamOptions(_ subjects: [String]) {
    guard let group = view.examChoice?.group else { return }

    let editor = examChoice ?? PlanEditor(goalId: view.goal.id, store: plans)
    examChoice = editor

    let result = String(
      localized: "\(subjects.formatted(.list(type: .and))) is in your plan.", table: "Today",
      comment: "After an exam choice, the subject or list of subjects the learner picked")
    editor.run {
      if await editor.chooseExamOptions(subjects, in: group, sentence: result),
        case .applied(_, let sentence) = editor.latest
      {
        announcePolitely(sentence)
      }
    }
  }

  private func answerUpload(_ request: TodayView.UploadRequest, with source: AttachedSource) {
    holdShownNotice()
    answeredUpload = AnsweredUpload(request: request, source: source)
  }

  @ViewBuilder
  private var notice: some View {
    switch shownNotice ?? view.notice {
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
      }
    case .practice:
      TodayLanguagePracticeSection(view: view, language: language)
    case .sourceChange:
      if let message = view.sourceChange {
        TodaySourceChangeSection(message: message)
      }
    case .exam:
      if let exam = view.exam {
        TodayExamMomentSection(
          moment: exam, checked: $examChecklist, open: { open(.examMoment) }, openExam: openExam)
      }
    case .examChoice:
      TodayExamChoiceSection(
        choice: view.examChoice, editor: examChoice, draft: $examChoiceDraft,
        open: { open(.examChoice) }, pick: pickExamOptions)
    case .focusTest:
      TodayFocusTestSection(
        offer: focusTestOffer, dismissal: focusTestDismissal, open: { open(.focusTest) },
        start: startFocusTest, dismiss: dismissFocusTest)
    case .uploadRequest:
      if let uploadRequest {
        TodayUploadRequestSection(
          request: uploadRequest, answer: answeredUpload, composer: uploadComposer,
          dismissal: uploadDismissal
        ) {
          open(.upload)
        } onAnswered: { source in
          answerUpload(uploadRequest, with: source)
        } onRead: { status in
          answeredUpload?.source.readStatus = status
        }
      }
    case .rebuild, nil:
      EmptyView()
    }
  }

  private func act(_ tap: Tap) {
    switch tap {
    case .keepGoing:
      guard case .finished(let next, _) = view.next, let offer = next.offer else { return }
      save(tap) { await offer.accept(plans: plans, learner: learner) }
    case .main:
      if let stop = view.next.upNext { start(stop, as: tap) }
    case .practiceInstead:
      if let practice = view.next.upNext?.practiceInstead { start(practice, as: tap) }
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
    // Past the free lessons, the stop's own screen says so, with no request to be refused.
    if stop.hold != nil || stop.needsIntro {
      tapTask.outcome = nil
      router.openStudy(.upNext(StopPlace(goalID: view.goal.id, stopKey: stop.key)))
      return
    }

    let request = StopPlace(stop, goalID: view.goal.id)

    // Main links a written lesson: it opens at once, and its stop starts with its run.
    if let lessonID = view.writtenLessonID(for: stop) {
      tapTask.outcome = nil
      store.forgetSkip()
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
  private func start(_ request: StopPlace, as tap: Tap) {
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
    guard busy == nil, let stop = view.next.upNext else { return }

    let request = StopPlace(stop, goalID: view.goal.id)
    busy = .skip
    tapTask.run {
      let result = await store.skip(request, kind: stop.kind)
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

  /// An onboarding mission's step on the path, started as Today starts its stops.
  private func openStop(_ request: StopPlace) {
    start(request, as: .stop(request.stopKey))
  }

  private func openMission(_ mission: StudyMission) {
    guard let opens = mission.opens else { return }

    guard let request = opens.stop else {
      router.open(opens, goalID: view.goal.id)
      return
    }

    if let stop = view.next.stops.first(where: {
      StopPlace($0, goalID: view.goal.id) == request
    }) {
      start(stop, as: .mission(mission.kind))
    } else {
      start(request, as: .mission(mission.kind))
    }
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
