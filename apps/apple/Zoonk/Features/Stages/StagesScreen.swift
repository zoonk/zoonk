import SwiftUI

struct StagesScreen: View {
  nonisolated static let title = LocalizedStringResource(
    "All stages", table: "Plan", comment: "All stages in a learning goal")

  let chapters: Bool

  var body: some View {
    ShownGoalPage { goal in
      GoalPlanView(goal: goal, chapters: chapters)
    }
    .hostsRevealStart()
    .onAppear { UsageAnalytics.track(.stagesViewed) }
    .barTitleAfterHero(
      String(localized: Self.title))
  }
}

private struct GoalPlanView: View {
  @Environment(LearnStore.self) private var home
  @Environment(\.isCoveredByTask) private var isCovered
  @Environment(\.scenePhase) private var scenePhase
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(PlanStore.self) private var store
  @Environment(\.revealStart) private var revealStart

  let goal: LearnerGoal
  let chapters: Bool

  var body: some View {
    let plan = store.plan(goalId: goal.id)
    let syllabus = store.syllabus(goalId: goal.id)
    let standing = store.standing(goalId: goal.id)

    Group {
      if goal.isSettingUp || revealStart?.keepsReveal == true {
        PlanSetupLeft(goal: goal)
          .modifier(GoalOptionsToolbar(goal: goal))
      } else if goal.kind == .language {
        content(plan: plan)
          .loads(home.stages(goalID: goal.id), refreshable: false)
          .loads(
            plan, syllabus, store.languageStanding(goalId: goal.id),
            store.languageUnits(goalId: goal.id))
      } else {
        content(plan: plan)
          .loads(home.stages(goalID: goal.id), refreshable: false)
          .loads(plan, syllabus, standing)
      }
    }
    .task(id: goal.rebuild) {
      await learner.followRebuild(goalID: goal.id)
    }
  }

  @ViewBuilder
  private func content(plan: Resource<PlanRead>) -> some View {
    switch plan.state {
    case .loaded(let read) where read.plan.ready:
      let following = !isCovered && scenePhase == .active && read.plan.nextChapter?.writing == true
      PlanContent(goal: goal, plan: read.plan, showsChapters: chapters)
        .task(id: following) {
          guard following else { return }
          while !Task.isCancelled {
            do {
              try await Task.sleep(for: .seconds(10))
            } catch {
              return
            }
            await plan.refresh()
          }
        }
    case .loaded, .empty, .failed(.notFound):
      PlanBuildingView(goal: goal) {
        await plan.refresh()
      }
      .lonePage()
      .modifier(GoalOptionsToolbar(goal: goal))
    case .failed:
      PageLoadFailure {
        Label {
          Text(
            "Couldn’t load your plan", tableName: "Plan",
            comment: "Title shown when the plan failed to load")
        } icon: {
          Image(systemName: "wifi.exclamationmark")
        }
      } description: {
        Text(
          "Check your connection and try again.", tableName: "Plan",
          comment: "Explains a failed load of the plan")
      } retry: {
        await plan.refresh()
      }
    case .idle, .loading:
      PageLoading()
    }
  }
}

/// Main's `daysLeftText`: the days left to a date, one way on every screen. An estimated date's
/// count is marked "~60 days left" and read "About 60 days left", and never says the day is here.
func daysLeftText(_ days: Int, estimated: Bool) -> (shown: String, spoken: String) {
  guard estimated else {
    let line =
      days == 0
      ? String(
        localized: "The day is here", table: "Plan", locale: .appLanguage,
        comment: "A goal whose target date is today")
      : String(
        localized: "\(days) days left", table: "Plan",
        locale: .appLanguage, comment: "How many days are left until the goal's date")
    return (line, line)
  }

  guard days > 0 else {
    let line = String(localized: "Day not set yet", table: "Plan", locale: .appLanguage)
    return (line, line)
  }

  return (
    String(
      localized: "~\(days) days left", table: "Plan",
      locale: .appLanguage, comment: "About how many days are left until the goal's estimated date"),
    String(
      localized: "About \(days) days left", table: "Plan",
      locale: .appLanguage, comment: "\"~60 days left\" read aloud: about how many days are left")
  )
}

/// Main's planless stages for a goal in setup: a test left halfway leads back to it, a ready plan
/// shows its reveal as Learn does, and otherwise the goal's name over the line its plan will fill,
/// with the way back to setup. Never an error or a wait, whatever its build's lookup says. Paused,
/// the bar resumes it.
private struct PlanSetupLeft: View {
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(AppRouter.self) private var router
  @Environment(\.revealStart) private var revealStart

  let goal: LearnerGoal

  var body: some View {
    let setup = onboarding.onboarding(goalID: goal.id)

    Group {
      if goal.status != .paused, let test = setup.value?.returningTest {
        testLeft(test)
          .lonePage()
      } else if goal.status == .active, let view = setup.value, showsReveal(view) {
        PlanStep(view: view, offersTailor: view.canTailor, pageTitle: Self.title)
      } else {
        inSetup
      }
    }
    .loads(setup, refreshable: false)
  }

  private static var title: LocalizedStringResource {
    StagesScreen.title
  }

  private func showsReveal(_ view: GoalOnboarding) -> Bool {
    revealStart?.keepsReveal == true
      || (view.planReadiness.ready && !view.planRevealed && view.required.isEmpty)
  }

  /// Main's `JourneyInSetup`.
  @ViewBuilder private var inSetup: some View {
    if goal.status == .paused {
      setupLine.resumeGoalBar()
    } else {
      setupLine.bottomBar {
        Button {
          router.open(.goalSetup(goalId: goal.id))
        } label: {
          Text(PlanBuildingView.continueSetup)
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      }
    }
  }

  private var setupLine: some View {
    ZoonkList {
      Section {
        PageHeader(Self.title)
      }
      .sectionSpacing(0)

      Section {
        VStack(alignment: .leading, spacing: 24) {
          // Capped at a phone's width, so on a wide screen the line stays by the title's edge.
          ComingPlanLine()
            .frame(maxWidth: 384, alignment: .leading)

          Text(verbatim: goal.displayName)
            .typeStyle(.section)
            .accessibilityAddTraits(.isHeader)
        }
      }
      .listRowSeparator(.hidden)
    }
  }

  private func testLeft(_ test: OnboardingTestStep) -> some View {
    StateMessage {
      Label {
        Text(test.resultReady ? TestCopy.resultReady : TestCopy.resume)
      } icon: {
        Image(systemName: "list.bullet.clipboard")
      }
    }
    .bottomBar {
      Button {
        router.open(.goalSetup(goalId: goal.id))
      } label: {
        Text(test.resultReady ? TestCopy.seeResult : TestCopy.continueSetup)
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }

}

private struct PlanContent: View {
  @Environment(LearnStore.self) private var home
  @State private var selected: String?
  @Environment(AppRouter.self) private var router
  @Environment(CertificatesStore.self) private var certificates
  @Environment(PlanStore.self) private var store
  @State private var adjusting: AdjustPlanSheet.Section?
  /// Sign-up opens once the editor closed, since one sheet can't open under another.
  @State private var signsUpNext = false
  @State private var sheet: PlanSheet?
  @Environment(TutorStore.self) private var tutor
  @State private var decisions = TutorPlanDecisions()
  @State private var buddyAnswers: [Components.Schemas.PlanChange] = []
  @State private var slotAnswer: PlanSlotAnswer?
  @State private var slotChecks = PlanSlotChecks()
  @State private var alphabetSkip = VisitRequest<Bool>()
  @State private var addBack = PlanAddBack()
  @State private var testedOutUndo = VisitRequest<TestedOutUndo>()
  @State private var rebuildRetry = VisitRequest<Bool>()
  /// The new plan arrived while the learner watched; gone on the next visit.
  @State private var rebuildReady = false

  let goal: LearnerGoal
  let plan: GoalPlan
  @State var showsChapters: Bool

  var body: some View {
    OpeningClock(availableAt: plan.examDate?.overAt) { now in
      page(at: now)
    }
  }

  private func page(at now: Date) -> some View {
    let syllabus = store.syllabus(goalId: goal.id).value
    let structure = syllabus.flatMap { $0.hasSubjectPages ? $0 : nil }
    let context: PlanContext = {
      var context = PlanContext(
        goal: goal, plan: plan, adjust: { adjusting = $0 },
        show: { sheet = $0 }, claimCertificate: claimCertificate, showClaim: show,
        slotChecks: slotChecks, alphabetSkip: alphabetSkip, addBack: addBack)
      let openingContext = context
      context.slotOpening = {
        SuggestionOpening(
          item: openingContext.suggestions(in: store).shown, editing: adjusting != nil)
      }
      return context
    }()
    let opening = context.slotOpening?()

    return PaneBeside(primaryShare: 0.65) {
      path(context: context, structure: structure, beside: true)
    } content: { beside in
      if beside {
        ZoonkList { settings(context: context, beside: true) }
      } else {
        path(context: context, structure: structure, beside: false)
      }
    }
    .resumeGoalBar(isShown: goal.status == .paused)
    .examOverBar(
      goal: goal, isShown: goal.status != .paused && goal.kind == .exam && plan.isExamOver(at: now)
    )
    .announcesStatus(rebuildStatus)
    .onChange(of: goal.rebuild) { old, new in
      rebuildReady = old == .preparing && new == .none
    }
    .modifier(PlanToolbar(context: context))
    .planSheets($sheet, context: context, slotAnswer: $slotAnswer)
    .presentsSheet(item: $adjusting, onDismiss: signUpAfterAdjusting) { section in
      AdjustPlanSheet(goal: goal, plan: plan, section: section, store: store) {
        signsUpNext = true
        adjusting = nil
      }
      .zoonkSheet()
    }
    .onChange(of: opening) { slotChecks.leave(except: opening) }
    // An exam's course can finish before its plan does.
    .loads(
      plan.state == .finished || goal.kind == .exam ? [store.planEnd(goalId: goal.id)] : [],
      refreshable: false
    )
    .onVisitEnd {
      slotAnswer?.editor.cancel()
      slotAnswer = nil
      decisions.leave()
      buddyAnswers = []
      alphabetSkip.leave()
      addBack.request.leave()
      rebuildRetry.leave()
      testedOutUndo.leave()
      slotChecks.leave()
    }
  }

  private func path(context: PlanContext, structure: GoalSyllabus?, beside: Bool) -> some View {
    let list = home.stages(goalID: goal.id).value
    let current = list?.stages.first { $0.state == .current || $0.closer?.value1.state == .current }
    return ScrollViewReader { scroll in
      ZoonkList {
        Section { planTitle(context) }
        rebuildNotice
        planChanges
        stages(structure)
        if !beside { settings(context: context, beside: false) }
        structureSections(context: context, structure: structure)
      }
      .onChange(of: current?.id, initial: true) { _, id in
        if showsChapters, !plan.stages.isEmpty {
          scroll.scrollTo("chapters", anchor: .top)
        } else if let id, selected == nil {
          scroll.scrollTo(id, anchor: .center)
        }
      }
    }
  }

  @ViewBuilder private func settings(context: PlanContext, beside: Bool) -> some View {
    if context.goal.kind == .exam, let examDate = context.plan.examDate {
      Section { ExamDateButton(context: context, examDate: examDate) }
    }
    PlanSuggestionSection(context: context, answer: $slotAnswer, isInline: beside)
    Section {
      PlanPausedRow(context: context)
      PlanAudienceRow(context: context)
    }
    PlanMoreSection(goal: goal, testRow: PlanTestRow(goalId: goal.id, plan: plan))
  }

  private struct TestedOutUndo {
    let id: String
    let outcome: TestedOutChangeCard.Undo
  }

  @ViewBuilder private var planChanges: some View {
    let remaining = (plan.buddyProposals ?? []).filter { proposal in
      !buddyAnswers.contains { $0.id == proposal.id }
    }
    ForEach(buddyAnswers + remaining, id: \.id) { change in
      TutorPlanChangeCard(change: change, lessonId: nil, decisions: decisions) { decision in
        await tutor.decide(change, goalId: goal.id, decision: decision).map { saved in
          buddyAnswers.removeAll { $0.id == saved.id }
          buddyAnswers.append(saved)
        }
      }
    }
    if let change = plan.changes.first(where: { $0.kind == "testedOut" }),
      change.canUndo || change.status == "undone"
    {
      TestedOutChangeCard(
        change: change,
        undo: testedOutUndo.outcome.flatMap { $0.id == change.id ? $0.outcome : nil },
        isSaving: testedOutUndo.isRunning
      ) {
        testedOutUndo.run {
          switch await store.undo(goalId: goal.id, changeId: change.id) {
          case .done(let saved):
            TestedOutUndo(id: change.id, outcome: saved == nil ? .refused : .restored)
          case .failed: TestedOutUndo(id: change.id, outcome: .failed)
          case .obsolete: nil
          }
        }
      }
      .id(change.id)
    }
  }

  @ViewBuilder private var rebuildNotice: some View {
    if goal.rebuild != .none {
      PlanRebuildNotice(goalID: goal.id, rebuild: goal.rebuild, retry: rebuildRetry)
    } else if rebuildReady {
      Section {
        Text(
          "Your new plan is ready.", tableName: "Plan"
        )
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
      }
    }
  }

  private func signUpAfterAdjusting() {
    if signsUpNext {
      signsUpNext = false
      router.present(.signIn)
    }
  }

  private var rebuildStatus: String? {
    if let words = goal.rebuild.words {
      return String(localized: words.title)
    }

    return rebuildReady ? String(localized: "Your new plan is ready.", table: "Plan") : nil
  }

  @ViewBuilder private func stages(_ structure: GoalSyllabus?) -> some View {
    let read = home.stages(goalID: goal.id)
    Section {
      switch read.state {
      case .loaded(let list):
        GoalStageList(
          list: list, subjects: structure?.subjects ?? [], paused: goal.status == .paused,
          open: openStage, selected: $selected
        )
        .onChange(of: list.subjects) {
          if !list.subjects.contains(where: { $0.name == selected }) { selected = nil }
        }
      case .failed:
        GoalLoadFailure { await read.refresh() }
      case .loading, .idle: ProgressView()
      case .empty: EmptyView()
      }
    }
  }

  private func openStage(_ row: GoalStageList.Row, closer: Bool) {
    if closer, let end = row.closer?.value1, let item = end.planItemId {
      if end.kind == .trickster {
        router.open(.challenge(planItemId: item))
        return
      }
      if let call = plan.stages.lazy.flatMap(\.chapters).compactMap(\.unitCall)
        .first(where: { $0.planItemId == item }), let block = call.block
      {
        router.open(.checkpoint(blockId: block.blockId, sessionId: block.sessionId))
        return
      }
    }
    if row.state == .current || row.closer?.value1.state == .current {
      router.showRoot(of: .learn)
    } else {
      router.open(.stage(row.id))
    }
  }

  private func planTitle(_ context: PlanContext) -> some View {
    let plan = context.plan
    let product = plan.productCourses?.first { $0.courseId == plan.course?.courseId }
    return VStack(alignment: .leading, spacing: 8) {
      ViewThatFits(in: .horizontal) {
        HStack(spacing: 8) {
          goalName.fixedSize()
          Spacer(minLength: 0)
          PlanHeaderActions(context: context)
        }
        VStack(alignment: .leading, spacing: 8) {
          goalName
          PlanHeaderActions(context: context)
        }
      }
      if let product { Text(product.release.label()).typeStyle(.note) }
    }
  }

  private var goalName: some View {
    HStack(spacing: 8) {
      Text(goal.displayName).typeStyle(.stepHeading).accessibilityAddTraits(.isHeader)
      if let progress = home.stages(goalID: goal.id).value?.progress {
        if goal.kind == .language
          ? store.languageStanding(goalId: goal.id).value != nil
          : store.standing(goalId: goal.id).value?.preparation != nil
        {
          Button {
            sheet = .standing(progress.value)
          } label: {
            GoalShare(progress: progress).frame(minHeight: 44)
          }
          .buttonStyle(.plain)
        } else {
          GoalShare(progress: progress)
        }
      }
    }
  }

  /// The claim opens what it wrote: the new certificate, or Certificates for several. They count
  /// as seen from here, so the next task's story doesn't award them again.
  private func claimCertificate() async -> PlanClaim? {
    switch await certificates.claim(goalID: goal.id) {
    case .done(let claimed) where !claimed.isEmpty:
      let unshown = claimed.filter { !$0.wasShown }.map(\.facts)
      let opened = unshown.isEmpty ? claimed.map(\.facts) : unshown
      certificates.closeMoments(unshown.map(\.code))

      if let only = opened.first, opened.count == 1 {
        return .certificate(code: only.code)
      } else {
        return .certificates
      }
    case .done, .failed: return nil
    case .obsolete: return .unchanged
    }
  }

  private func show(_ claim: PlanClaim) {
    switch claim {
    case .certificate(let code): sheet = .certificate(code: code)
    case .certificates: router.present(.account(.certificates))
    case .unchanged: break
    }
  }

  @ViewBuilder
  private func structureSections(context: PlanContext, structure: GoalSyllabus?) -> some View {
    PlanPendingRedoSection(plan: context.plan)

    ForEach(context.plan.productCourses ?? [], id: \.courseId) { product in
      OptionalChapters(chapters: product.chapters)
    }

    if !context.plan.stages.isEmpty {
      PageSection {
        if goal.kind == .language,
          let alphabet = store.languageUnits(goalId: goal.id).value?.alphabet
        {
          PlanAlphabetRow(alphabet: alphabet, goalId: goal.id, skip: context.alphabetSkip)
        }
        QuietFoldButton(
          label: Text("Chapters", tableName: "Plan", comment: "Opens the chapters of the plan"),
          isOpen: $showsChapters
        )
        .id("chapters")
        if showsChapters {
          ForEach(plan.stages) { stage in
            ForEach(stage.chapters) { chapter in
              PlanChapterRow(context: context, chapter: chapter)
              if let call = chapter.unitCall { PlanUnitCallRow(call: call, context: context) }
            }
          }
        }
      } header: {
        EmptyView()
      }
    }

    if let structure, goal.kind != .exam {
      PlanSyllabusSection(
        goalKind: goal.kind, syllabus: structure, choices: context.plan.examChoices)
    }

    PlanSkippedSection(context: context)
  }
}

private struct OptionalChapters: View {
  let chapters: [GoalPlan.ProductCourse.Chapter]
  @State private var showsAll = false

  var body: some View {
    if let first = chapters.first {
      PageSection {
        row(first)
        if chapters.count > 1 {
          QuietFoldButton(
            label: Text("\(chapters.count - 1) more chapters", tableName: "Plan"),
            isOpen: $showsAll)
          if showsAll {
            ForEach(chapters.dropFirst(), id: \.chapterId) { chapter in
              row(chapter)
            }
          }
        }
      } header: {
        EmptyView()
      }
    }
  }

  private func row(_ chapter: GoalPlan.ProductCourse.Chapter) -> some View {
    PageLink(route: .chapter(chapterId: chapter.chapterId)) {
      ListRow(chapter.title) {
        Image(systemName: "book")
      }
    }
  }
}

/// What claiming the plan's certificates earned, for the Plan to show.
enum PlanClaim {
  case certificate(code: String)
  case certificates
  case unchanged
}

@MainActor
struct PlanContext {
  let goal: LearnerGoal
  let plan: GoalPlan
  var adjust: (AdjustPlanSheet.Section) -> Void
  var show: (PlanSheet) -> Void
  /// Nil when it didn't save; `showClaim` shows what it earned.
  var claimCertificate: () async -> PlanClaim? = { nil }
  var showClaim: (PlanClaim) -> Void = { _ in }
  /// The screen's, above its panes.
  var slotChecks = PlanSlotChecks()
  var slotOpening: (() -> SuggestionOpening)?
  /// A language plan's "I can already read it"; true once the alphabet is skipped.
  var alphabetSkip = VisitRequest<Bool>()
  /// "Add back" on the skipped rows.
  var addBack = PlanAddBack()

  var isPaused: Bool { goal.status == .paused }
}

/// One opening of the Plan's suggestion: whatever changes a field (paged past, a refresh
/// that shows another, another goal, the editor opened) ends what the opening asked for. Nothing
/// else does: the rest of the plan can change under it.
struct SuggestionOpening: Equatable {
  /// The suggestion shown.
  let item: PlanSlotItem?
  /// The Plan's editor: the learner changes the plan by hand, and nothing lands under it.
  let editing: Bool
}

/// Main's `PausedRow`: a paused goal says so under its top.
struct PlanPausedRow: View {
  let context: PlanContext

  var body: some View {
    if context.isPaused {
      ListRow(
        Text(
          "Paused", tableName: "Plan",
          comment: "[status] Under the plan's top while the learner's goal is paused.")
      ) {
        Image(systemName: "pause")
      }
    }
  }
}
