import SwiftUI

struct LearnGoalView: View {
  @Environment(\.isCoveredByTask) private var isCovered
  @Environment(\.lessonPlayer) private var lessonPlayer
  @Environment(BrandsStore.self) private var brands
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(LearnStore.self) private var store
  @Environment(PlanStore.self) private var plans
  @Environment(GoalSwitch.self) private var goalSwitch
  @Environment(OnboardingMissionsStore.self) private var onboardingMissions

  let view: LearnView
  var pick: Resource<PickedStage>?
  private var picked: PickedStage? { pick?.value }
  private var isPicking: Bool {
    guard let pick else { return false }
    if case .empty = pick.state { return false }
    return true
  }

  enum Tap: Equatable {
    case addBack
    case keepGoing
    case main
    case mission(StudyMission.Kind)
    case prepare
    case skip
    case stop(String)

    var stopKey: String? {
      if case .stop(let key) = self { key } else { nil }
    }
  }

  @State private var busy: Tap?
  @State private var tapTask = VisitRequest<Tap>()
  @State private var examOver = ExamOverSave()
  @State private var sheet: LearnSheet?
  @State private var afterSheet: LearnAfterSheet?
  /// The notice Learn opened with stays while the learner is here, so answering it shows what the
  /// answer did; the next waits for the next visit or day. Learn opens on its first settled read, not on
  /// the stored one shown while a newer read loads.
  @State private var shownNotice: Components.Schemas.LearnQuietRow.KindPayload?
  @State private var focusTestDismissal = VisitRequest<Bool>()
  /// Learn stops carrying the Focus test once Not now saves, so its answer keeps it while it's sent.
  @State private var dismissedFocusTest: FocusTestSummary.Size?
  @State private var rebuildRetry = VisitRequest<Bool>()
  @State private var examChecklist: Set<ExamView.ChecklistItem> = []
  @State private var examChoice: PlanEditor?
  @State private var examChoiceDraft: [String] = []
  @State private var answeredUpload: AnsweredUpload?
  @State private var uploadDismissal = VisitRequest<Bool>()
  @State private var uploadComposer = MaterialComposer(capacity: 1)
  @State private var rereadForLessonsAt: Date?
  @FocusState private var keyboard: LearnSheet?
  @AccessibilityFocusState private var voiceOver: LearnSheet?
  @State private var undoSkip = VisitRequest<Bool>()

  private var failed: Tap? { tapTask.outcome }
  /// None before the learner's first activity.
  private var energy: Double? { learner.summary.value?.buddy.energy }

  var body: some View {
    PaneBeside(primaryShare: 0.68) {
      ZoonkList { main(isBeside: true) }
    } content: { isBeside in
      ZoonkList {
        if !isBeside {
          main(isBeside: false)
        } else {
          if let energy { Section { LearnEnergyRow(energy: energy) } }
          missions(isBeside: true)
          WeekSection(week: view.week) { open(.week) }
        }
      }
      .environment(\.isLearnAside, isBeside)
    }
    .bottomBar(note: barNote) { EmptyView() }
    .onChange(of: router.pickedStageID) {
      tapTask.leave()
      busy = nil
    }
    .presentsSheet(item: $sheet, onDismiss: finishSheet, content: sheetContent)
    .onChange(of: sheet.map(canShow) == false) { _, isGone in
      if isGone { sheet = nil }
    }
    .onChange(of: uploadDismissal.outcome) { _, dismissed in
      guard dismissed == true, !isCovered else { return }
      keyboard = .missions
      voiceOver = .missions
    }
    .onAppear(perform: startVisit)
    .onChange(of: isCovered) {
      if !isCovered {
        startVisit()
      }
    }
    .onChange(of: view.week.today) {
      shownNotice = settledNotice
    }
    .onChange(of: settledNotice) {
      if shownNotice == nil {
        shownNotice = settledNotice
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
      view.cover != .rebuild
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
    .task(id: view.sessionNext.isWriting && !isCovered ? view.goal.id : nil) {
      if view.sessionNext.isWriting, !isCovered {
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
      router.leaveLearn()
      tapTask.leave()
      busy = nil
      examOver.leave()
      examChoice?.cancel()
      focusTestDismissal.leave()
      rebuildRetry.leave()
      uploadDismissal.leave()
      undoSkip.leave()
    }
    // Files on their way keep going under a lesson.
    .onDisappear { uploadComposer.leave() }
  }

  @ViewBuilder private func main(isBeside: Bool) -> some View {
    Section {
      LearnStageView(
        view: view, pick: isPicking ? pick : nil,
        buddy: learner.summary.value?.buddy ?? BuddyLook(),
        busy: busy?.stopKey, open: openRow, replay: openStop,
        addBack: .init(isBusy: busy == .addBack, failed: failed == .addBack, run: addBack)
      ) { next }
      .listRowSeparator(.hidden)
      .rowInsets(.all, 0)
      if let key = failed?.stopKey, key != view.quiet?.stop?.key || isPicking {
        StopFailure()
      }
    }.sectionSpacing(12)
    if !isPicking {
      companyNotice
      if let finished = view.shownFinish {
        if view.coverStop != nil {
          Button {
            router.open(.startGoal())
          } label: {
            Text("New goal", tableName: "Navigation")
          }
          .buttonStyle(.outline)
          .controlSize(.large)
          .frame(maxWidth: .infinity)
        }
        ForEach(finished.offer?.courses ?? []) { course in
          PageLink(route: .course(courseId: course.courseId, title: course.title)) {
            finished.offer?.courseRow(course)
          }
        }
      }
      UnfinishedGoalSection()
      Section {
        notice
        if !isBeside {
          if let energy { LearnEnergyRow(energy: energy) }
          missions(isBeside: false)
        }
        if let shown = view.allowance?.shown(.lessonStart), view.notice == .allowance {
          LearnLimitRow(allowance: shown.allowance, limit: shown.limit) { open(.limit) }
        } else {
          quiet
        }
      }.sectionSpacing(12).sectionTopSeparator()
      if view.quiet == nil { news }
    }
  }

  private func openRow(_ stop: GoalStop) {
    guard busy == nil else { return }
    if stop.kind == .lesson, let id = stop.lessonId {
      if stop.isOver {
        router.open(.lesson(lessonId: id))
        return
      }
      if picked?.lessonStatus[id] == .ready, stop.wait == nil, stop.hold == nil {
        store.forgetSkip()
        router.openLesson(id, startingStop: StopPlace(stop, goalID: view.goal.id))
        return
      }
    }
    start(stop, as: .stop(stop.key))
  }

  @ViewBuilder private var next: some View {
    switch view.shownCover {
    case .examOver:
      let reported = view.exam?.resultReported == true
      let line =
        reported
        ? String(
          localized: "Keep going from where you are.", table: "Home",
          comment: "After reporting a result")
        : String(
          localized: "Add your result, or keep going from where you are.", table: "Home",
          comment: "Options after the exam")
      NextCover(
        cover: StudyCover(
          art: .finish,
          title: String(localized: "Your exam is over", table: "Home", comment: "After exam day"),
          line: line)
      ) {
        if !reported {
          Button(action: openExam) {
            Text("Add result", tableName: "Home", comment: "Opens the exam to record a result")
          }.buttonStyle(.outline)
        }
        BusyButton(isBusy: examOver.pressed == .keepStudying) {
          answerAfterExam(.keepStudying)
        } label: {
          Text("Keep studying", tableName: "Plan")
        }.buttonStyle(.mainAction)
      }
    case .examDay:
      if let exam = view.exam {
        NextCover(cover: StudyCover(art: .finish, title: exam.title, line: exam.dayLine)) {
          if exam.checklist.isEmpty {
            Button(action: openExam) { exam.openLabel }.buttonStyle(.mainAction)
          } else {
            Button {
              open(.examMoment)
            } label: {
              Text("See the checklist", tableName: "Home", comment: "Opens the exam day checklist")
            }.buttonStyle(.mainAction)
          }
        }
      }
    case .stop:
      if let stop = view.coverStop {
        let unwritten =
          stop.kind == .lesson && stop.lessonId == nil
          ? String(
            localized: "Your next lessons", table: "Home",
            comment: "Title over the button that gets the next lessons written") : nil
        NextCover(
          cover: stop.cover(title: unwritten),
          progress: stop.status == .active && stop.answeredShare > 0 ? stop.answeredShare : nil,
          askedOften: stop.kind == .lesson && view.stage?.askedOften == true,
          failure: coverFailure
        ) {
          actions
        }
      } else if busy == .skip || view.sessionNext.isWriting {
        ProgressView().frame(maxWidth: .infinity)
      } else {
        actions
      }
    case .finished:
      if let fight = view.coverStop {
        NextCover(cover: fight.cover(), failure: coverFailure) { actions }
      } else {
        NextCover(
          cover: StudyCover(
            art: .finish,
            title: view.shownFinish?.offer?.coverTitle
              ?? String(localized: "You finished your plan.", table: "Home"),
            line: view.shownFinish?.offer?.isOneStep == true
              ? String(localized: "Starts where you finished.", table: "Session") : ""),
          failure: coverFailure
        ) {
          if view.shownFinish?.offer?.isOneStep == true {
            actions
          } else {
            Button {
              router.open(.startGoal())
            } label: {
              Text("New goal", tableName: "Navigation")
            }.buttonStyle(.mainAction)
          }
        }
      }
    case .rebuild, .unrecognized:
      if let rebuild = view.rebuild, let words = rebuild.words {
        NextCover(
          cover: StudyCover(
            art: .lesson(nil, held: true), title: String(localized: words.title),
            line: rebuild.isStopped ? words.body.map { String(localized: $0) } ?? "" : "")
        ) {
          if rebuild.isStopped {
            LearnRebuildAction(goalID: view.goal.id, rebuild: rebuild, retry: rebuildRetry)
          }
        }
      }
    }
  }

  private var actions: some View {
    LearnActions(
      next: view.sessionNext, stop: view.coverStop, busy: busy, failed: failed == .main, tap: act)
  }

  @ViewBuilder private var quiet: some View {
    if let stop = view.quiet?.stop {
      Button {
        openRow(stop)
      } label: {
        LearnRow(
          title:
            view.notice == .mistakes
            ? Text(
              "Practice your mistakes", tableName: "Home",
              comment: "Opens today's mistakes practice")
            : Text(verbatim: stop.displayTitle)
        ) {
          KindMark(kind: stop.kind == .lesson ? .review : stop.learnKind)
        } value: {
          if stop.status == .active {
            Text("Continue", tableName: "Home")
          } else if let count = stop.questionCount {
            Text(count)
          }
        }.disclosureChevron().coveredBySpinner(busy == .stop(stop.key), alignment: .trailing)
      }.tint(.primary)
      if failed == .stop(stop.key) { StopFailure() }
    } else if view.notice == .pronunciation {
      LearnLanguagePracticeRow(view: view, language: language)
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

  @ViewBuilder private func missions(isBeside: Bool) -> some View {
    LearnMissions(
      view: view, busy: busy, failed: failed, isBeside: isBeside,
      open: open, openMission: openMission
    )
    .focused($keyboard, equals: .missions)
    .accessibilityFocused($voiceOver, equals: .missions)
    if learner.summary.value?.identity.isAnonymous == false, let mission = view.pageMission,
      mission.next != nil
    {
      PageMissionRow(mission: mission) { open(.page) }
    }
  }

  private var barNote: BarNote? {
    if view.examOver {
      return examOver.request.outcome == true ? BarNote(.didntSave) : nil
    }

    // A skipped topic's own page brings it back with "Add back".
    return isPicking ? nil : SkipUndo.note(home: store, plans: plans, undo: undoSkip)
  }

  private var coverFailure: LocalizedStringResource? {
    switch failed {
    case .main:
      LocalizedStringResource(
        "We couldn’t open the next step. Try again.", table: "Home",
        comment: "Opening the day's next step failed")
    case .keepGoing, .prepare, .skip: .didntSave
    case .addBack, .mission, .stop, nil: nil
    }
  }

  private var language: LanguageTodayView? {
    view.goal.kind == .language ? store.languageToday(goalID: view.goal.id).value : nil
  }

  private var uploadRequest: LearnView.UploadRequest? {
    answeredUpload?.request ?? view.uploadRequest
  }

  private var focusTestOffer: FocusTestSummary.Size? {
    view.focusTest ?? (focusTestDismissal.isRunning ? dismissedFocusTest : nil)
  }

  @ViewBuilder
  private func sheetContent(_ sheet: LearnSheet) -> some View {
    switch sheet {
    case .examChoice:
      if let choice = view.examChoice {
        LearnExamChoiceSheet(
          choice: choice, editor: examChoice, draft: $examChoiceDraft, pick: pickExamOptions)
      }
    case .examMoment:
      if let exam = view.exam {
        LearnExamMomentSheet(moment: exam, checked: $examChecklist, openExam: openExam)
      }
    case .focusTest:
      if let focusTestOffer {
        LearnFocusTestSheet(
          offer: focusTestOffer, dismissal: focusTestDismissal, start: startFocusTest,
          dismiss: dismissFocusTest)
      }
    case .limit:
      if let shown = view.allowance?.shown(.lessonStart) {
        LearnLimitSheet(allowance: shown.allowance, limit: shown.limit) {
          close(then: .subscribe)
        }
      }
    case .sourceChange:
      if let message = view.sourceChange {
        DetailsSheet(
          title: Text("What changed", tableName: "Home", comment: "A change to the goal's sources")
        ) {
          Text(message)
        } footer: {
          EmptyView()
        }
      }
    case .page:
      if let mission = view.pageMission {
        PageMissionSheet(mission: mission) { step in close(then: .open(.ownPage(step: step))) }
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
        LearnUploadRequestSheet(
          request: uploadRequest, answer: answeredUpload, composer: uploadComposer,
          dismissal: uploadDismissal, onAnswered: { answerUpload(uploadRequest, with: $0) })
      }
    case .week:
      LearnWeekSheet(goalID: view.goal.id, week: view.week) {
        close(then: .open(.collection))
      }
    }
  }

  /// Whether Learn still has what the sheet holds: an answer or a newer read can take it away.
  private func canShow(_ sheet: LearnSheet) -> Bool {
    let notice = shownNotice ?? view.notice

    switch sheet {
    case .examChoice:
      if case .applied = examChoice?.latest { return false }
      return notice == .examChoice && view.examChoice != nil
    case .examMoment:
      return view.cover == .examDay && view.exam != nil
    case .focusTest:
      return notice == .focusTest && focusTestDismissal.outcome != true && focusTestOffer != nil
    case .limit:
      return view.allowance?.shown(.lessonStart) != nil
    case .sourceChange: return notice == .sourceChange && view.sourceChange != nil
    case .page: return view.pageMission?.next != nil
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

  private func open(_ sheet: LearnSheet) {
    self.sheet = sheet
  }

  private func close(then next: LearnAfterSheet) {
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
      localized: "\(subjects.formatted(.list(type: .and))) is in your plan.", table: "Home",
      comment: "After an exam choice, the subject or list of subjects the learner picked")
    editor.run {
      if await editor.chooseExamOptions(subjects, in: group, sentence: result),
        case .applied(_, let sentence) = editor.latest
      {
        announcePolitely(sentence)
      }
    }
  }

  private func answerUpload(_ request: LearnView.UploadRequest, with source: AttachedSource) {
    holdShownNotice()
    answeredUpload = AnsweredUpload(request: request, source: source)
  }

  @ViewBuilder
  private var notice: some View {
    switch shownNotice ?? view.notice {
    case .sourceChange:
      if let message = view.sourceChange {
        LearnDecisionRow(mark: "clock.arrow.circlepath", title: Text(message)) {
          open(.sourceChange)
        }
      }
    case .examChoice:
      LearnExamChoiceSection(choice: view.examChoice, editor: examChoice) { open(.examChoice) }
    case .focusTest:
      LearnFocusTestSection(offer: focusTestOffer, dismissal: focusTestDismissal) {
        open(.focusTest)
      }
    case .uploadRequest:
      if let uploadRequest {
        LearnUploadRequestSection(
          request: uploadRequest, answer: answeredUpload, dismissal: uploadDismissal,
          open: { open(.upload) }, onRead: { answeredUpload?.source.readStatus = $0 })
      }
    case .rebuild:
      if view.cover != .rebuild, let rebuild = view.rebuild, let words = rebuild.words {
        LearnRow(title: Text(words.title), description: words.body.map { Text($0) }) {
          if rebuild.isStopped {
            StoppedRebuildMark(rebuild: rebuild)
          } else {
            ProgressView().controlSize(.small)
          }
        } value: {
          if rebuild.isStopped {
            LearnRebuildAction(goalID: view.goal.id, rebuild: rebuild, retry: rebuildRetry)
          }
        }
        .announcesStatus(String(localized: words.title))
      }
    case .pronunciation, .unrecognized, .allowance, .returning, .mistakes, nil:
      EmptyView()
    }
  }

  private func act(_ tap: Tap) {
    switch tap {
    case .keepGoing:
      guard case .finished(let next, _) = view.sessionNext, let offer = next.offer else { return }
      save(tap) { await offer.accept(plans: plans, learner: learner) }
    case .main:
      if let stop = view.coverStop { start(stop, as: tap) }
    case .prepare:
      save(tap) {
        if case .failed = await store.prepareNext(goalID: view.goal.id) { false } else { true }
      }
    case .skip:
      skip()
    case .addBack, .mission, .stop:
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
      guard !Task.isCancelled else { return nil }
      busy = nil

      switch result {
      case .done(let destination):
        if case .upNext = destination, case .writing(.questions, _) = store.writing(request),
          let closer = (picked?.stage ?? view.stage)?.closer, closer.stopKey == request.stopKey,
          let challenge = closer.challenge
        {
          router.open(challenge)
        } else {
          router.openStudy(destination)
        }
      case .failed: return tap
      case .obsolete: break
      }

      return nil
    }
  }

  private func skip() {
    guard busy == nil, let stop = view.sessionNext.upNext else { return }

    let request = StopPlace(stop, goalID: view.goal.id)
    busy = .skip
    tapTask.run {
      let result = await store.skip(
        request, kind: stop.kind, topic: stop.canSkipTopic ?? false)
      if case .done = result, !Task.isCancelled { await store.learn.load() }
      guard !Task.isCancelled else { return nil }
      busy = nil

      switch result {
      case .done(let skip):
        if skip.skipped {
          UsageAnalytics.track(.studyBlockSkipped(kind: stop.kind.blockKind, surface: .learn))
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

  /// Its lessons are the next ones again, so it opens as the learner's own stage.
  private func addBack(_ stop: GoalStop) {
    save(.addBack) {
      guard
        case .done(true) = await plans.addBack(
          goalId: view.goal.id, key: stop.key, topic: true)
      else { return false }
      store.forgetSkip()
      await store.learn.load()
      router.showStage(nil)
      return true
    }
  }

  private func answerAfterExam(_ answer: ExamOverButtons.Answer) {
    examOver.save(answer, goalId: view.goal.id, store: plans, router: router)
  }

  private func openStop(_ request: StopPlace) {
    start(request, as: .stop(request.stopKey))
  }

  private func openMission(_ mission: StudyMission) {
    guard let opens = mission.opens else { return }

    guard let request = opens.stop else {
      router.open(opens, goalID: view.goal.id)
      return
    }

    if let stop = view.sessionNext.stops.first(where: {
      StopPlace($0, goalID: view.goal.id) == request
    }) {
      start(stop, as: .mission(mission.kind))
    } else {
      start(request, as: .mission(mission.kind))
    }
  }

  /// The review, the missions and the week belong to the learner's day, so Learn is read again as
  /// the next one starts.
  private func rereadTomorrow() async {
    let calendar = Calendar.current

    guard
      let midnight = view.dayEndsAt.map(dateFromEpochMilliseconds)
        ?? calendar.nextDate(
          after: .now, matching: DateComponents(hour: 0, minute: 0), matchingPolicy: .nextTime),
      (try? await Task.sleep(for: .seconds(max(0, midnight.timeIntervalSinceNow + 1)))) != nil
    else { return }

    await store.learn.refresh()
  }

  private var lessonsReturnAt: Date? {
    guard case .usedUp(_, let availableAt?) = view.allowance?.shown(.lessonStart)?.limit else {
      return nil
    }

    return availableAt
  }

  /// At the cap, Learn is read again once when the next free lesson comes back, so the limit's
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
    await store.learn.refresh()
  }

  private var settledNotice: Components.Schemas.LearnQuietRow.KindPayload? {
    if store.learn.isRefreshing {
      return nil
    }

    if case .loading = store.learn.freshState {
      return nil
    }

    return view.notice
  }

  /// Answering the stored read's notice before the newer read lands holds it, so its result stays.
  private func holdShownNotice() {
    if shownNotice == nil {
      shownNotice = view.notice
    }
  }

  /// Main reads Learn afresh on each visit (back from a lesson or another tab): what the learner
  /// answered stays only while they're here.
  private func startVisit() {
    shownNotice = settledNotice
    examChoice = nil
    examChoiceDraft = []
    tapTask.outcome = nil
    answeredUpload = nil
    UsageAnalytics.track(.learnViewed)
  }
}

private struct LanguageTodayLoading: ViewModifier {
  @Environment(LearnStore.self) private var store

  let goal: LearnView.Goal

  func body(content: Content) -> some View {
    if goal.kind == .language, store.view?.notice == .pronunciation {
      content.loads(store.languageToday(goalID: goal.id), refreshable: false)
    } else {
      content
    }
  }
}
