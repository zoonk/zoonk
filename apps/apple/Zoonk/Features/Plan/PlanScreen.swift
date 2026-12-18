import SwiftUI

struct PlanScreen: View {
  var body: some View {
    ShownGoalPage { goal in
      GoalPlanView(goal: goal)
    }
    .barTitleAfterHero(
      String(localized: "Plan", table: "Plan", comment: "Title of the Plan tab"))
  }
}

private struct GoalPlanView: View {
  @Environment(\.isCoveredByTask) private var isCovered
  @Environment(\.scenePhase) private var scenePhase
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(PlanStore.self) private var store

  let goal: LearnerGoal

  var body: some View {
    let plan = store.plan(goalId: goal.id)
    let syllabus = store.syllabus(goalId: goal.id)
    let standing = store.standing(goalId: goal.id)

    Group {
      if goal.isSettingUp {
        PlanSetupLeft(goal: goal)
          .modifier(GoalOptionsToolbar(goal: goal))
      } else if goal.kind == .language {
        content(plan: plan)
          .loads(
            plan, syllabus, store.languageStanding(goalId: goal.id),
            store.languageUnits(goalId: goal.id))
      } else {
        content(plan: plan)
          .loads(plan, syllabus, standing)
      }
    }
    .task(id: goal.planRebuild) {
      await learner.followRebuild(goalID: goal.id)
    }
  }

  @ViewBuilder
  private func content(plan: Resource<PlanRead>) -> some View {
    switch plan.state {
    case .loaded(let read) where read.plan.ready:
      let following = !isCovered && scenePhase == .active && read.plan.nextChapter?.writing == true
      PlanContent(goal: goal, plan: read.plan)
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

/// A plan is built while the questions are still answered, on a time the learner hasn't chosen
/// yet, so the Plan leads back to them as Today does. Paused, nothing asks for them until the
/// learner resumes the goal.
private struct PlanSetupLeft: View {
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(AppRouter.self) private var router

  let goal: LearnerGoal

  var body: some View {
    Group {
      if goal.status == .paused {
        paused
      } else {
        let setup = onboarding.onboarding(goalID: goal.id)
        questionsLeft(setup.value?.returningTest)
          .loads(setup, refreshable: false)
      }
    }
    .lonePage()
  }

  private func questionsLeft(_ test: OnboardingTestStep?) -> some View {
    StateMessage {
      Label {
        if let test {
          Text(test.resultReady ? TestCopy.resultReady : TestCopy.resume)
        } else {
          Text(
            "Your plan comes after a few questions", tableName: "Plan",
            comment: "The Plan of a goal whose setup questions are left")
        }
      } icon: {
        Image(systemName: "list.bullet.clipboard")
      }
    } description: {
      if test == nil {
        Text(
          "Answer them and we’ll plan your lessons until you reach your goal.", tableName: "Plan",
          comment: "Why the Plan waits for the goal's setup questions")
      }
    }
    .bottomBar {
      Button {
        router.open(.goalSetup(goalId: goal.id))
      } label: {
        Text(test?.resultReady == true ? TestCopy.seeResult : TestCopy.continueSetup)
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }

  private var paused: some View {
    StateMessage {
      Label {
        Text(
          "This goal is paused", tableName: "Plan",
          comment: "Title of the Plan's notice for a paused goal")
      } icon: {
        Image(systemName: "pause.circle")
      }
    } description: {
      Text(
        "Nothing is planned until you resume it.", tableName: "Plan",
        comment: "Explains a paused goal")
    }
    .resumeGoalBar()
  }
}

private struct PlanContent: View {
  @Environment(\.stacksContent) private var isStacked
  @Environment(AppRouter.self) private var router
  @Environment(CertificatesStore.self) private var certificates
  @Environment(PlanStore.self) private var store
  @State private var adjusting: AdjustPlanSheet.Section?
  @State private var sheet: PlanSheet?
  @Environment(TutorStore.self) private var tutor
  @Environment(\.lessonPlayer) private var player
  @State private var decisions = TutorPlanDecisions()
  /// The goal's worlds: one with something running gets a row in "More".
  @State private var worlds: Resource<[SituationWorld]>?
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

  var body: some View {
    OpeningClock(availableAt: plan.examDate?.overAt) { now in
      page(at: now)
    }
  }

  private var runningWorlds: [SituationWorld] {
    worlds?.value?.filter { !$0.pending.isEmpty } ?? []
  }

  private func readWorlds() {
    guard let player else { return }
    let goalId = goal.id

    worlds = player.cache.resource(audience: .signedIn, domains: [.worlds]) {
      [api = player.api] session in
      guard let session else { return nil }
      return try await api.worlds(goalId: goalId, token: session.bearerToken)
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
          item: openingContext.suggestions(in: store).shown,
          inSheet: sheet?.isSuggestion == true, editing: adjusting != nil)
      }
      return context
    }()
    let opening = context.slotOpening?()

    return GeometryReader { proxy in
      if PaneSpace(proxy).pages(primaryShare: 0.5, stacked: isStacked) != nil {
        ZoonkList {
          rebuildNotice
          // Main's wide page: the plan in the column, and beside it the aside with the numbers,
          // the suggestion, the plan's settings and the other places.
          BlockGridSection(asideWidth: 300) {
            VStack(alignment: .leading, spacing: 32) {
              PageSection {
                planTitle(context)
                  .rowSeparatorHiddenBelow()
              } header: {
                EmptyView()
              }

              structureSections(context: context, structure: structure)
            }

            VStack(alignment: .leading, spacing: 32) {
              PageSection {
                PlanSummary(context: context)
                  .rowSeparatorHiddenBelow()
                PlanPausedRow(context: context)
                PlanAudienceRow(context: context)
              } header: {
                EmptyView()
              }
              planChanges
              PlanSuggestionSection(context: context, answer: $slotAnswer, isInline: true)
              PlanMoreSection(
                goal: goal, testRow: PlanTestRow(goalId: goal.id, plan: plan),
                worlds: runningWorlds)
            }
          }
        }
        .sheetColumn()
        .paneSplit(true)
      } else {
        ZoonkList {
          header(context)
          rebuildNotice
          planChanges
          PlanSuggestionSection(context: context, answer: $slotAnswer)
          Section {
            PlanPausedRow(context: context)
            PlanAudienceRow(context: context)
          }
          structureSections(context: context, structure: structure)
          PlanMoreSection(
            goal: goal, testRow: PlanTestRow(goalId: goal.id, plan: plan), worlds: runningWorlds)
        }
      }
    }
    .onChange(of: goal.id, initial: true) { readWorlds() }
    .loads(worlds.map { [$0] } ?? [], refreshable: false)
    .resumeGoalBar(isShown: goal.status == .paused)
    .examOverBar(
      goal: goal, isShown: goal.status != .paused && goal.kind == .exam && plan.isExamOver(at: now)
    )
    .announcesStatus(rebuildStatus)
    .onChange(of: goal.planRebuild) { old, new in
      rebuildReady = old == .preparing && new == ContentCountry.Rebuild.none
    }
    .modifier(PlanToolbar(context: context))
    .planSheets($sheet, context: context, slotAnswer: $slotAnswer)
    .sheet(item: $adjusting) { section in
      AdjustPlanSheet(goal: goal, plan: plan, section: section, store: store)
        .zoonkSheet()
    }
    .onChange(of: opening) { slotChecks.leave(except: opening) }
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

  private struct TestedOutUndo {
    let id: String
    let restored: Bool
  }

  @ViewBuilder private var planChanges: some View {
    let remaining = (plan.buddyProposals ?? []).filter { proposal in
      !buddyAnswers.contains { $0.id == proposal.id }
    }
    ForEach(buddyAnswers + remaining, id: \.id) { change in
      TutorPlanChangeCard(change: change, lessonId: nil, decisions: decisions) { decision in
        switch await tutor.decide(change, goalId: goal.id, decision: decision) {
        case .done(let saved):
          buddyAnswers.removeAll { $0.id == saved.id }
          buddyAnswers.append(saved)
          return .done(())
        case .failed(let error): return .failed(error)
        case .obsolete: return .obsolete
        }
      }
    }
    if let change = plan.changes.first(where: { $0.kind == "testedOut" }),
      change.canUndo || change.status == "undone"
    {
      let outcome = testedOutUndo.outcome.flatMap { $0.id == change.id ? $0.restored : nil }

      TestedOutChangeCard(
        change: change, isUndone: outcome == true,
        isSaving: testedOutUndo.isRunning, failed: outcome == false
      ) {
        testedOutUndo.run {
          switch await store.undo(goalId: goal.id, changeId: change.id) {
          case .done(let saved): TestedOutUndo(id: change.id, restored: saved?.status == "undone")
          case .failed: TestedOutUndo(id: change.id, restored: false)
          case .obsolete: nil
          }
        }
      }
      .id(change.id)
    }
  }

  @ViewBuilder private var rebuildNotice: some View {
    if let rebuild = goal.planRebuild, rebuild != .none {
      PlanRebuildNotice(goalID: goal.id, failed: rebuild == .failed, retry: rebuildRetry)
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

  private var rebuildStatus: String? {
    switch goal.planRebuild {
    case .preparing:
      String(
        localized: "Getting your new plan ready", table: "Plan")
    case .failed:
      String(
        localized: "Your new plan couldn’t be made", table: "Plan")
    case .some(.none), nil:
      rebuildReady
        ? String(
          localized: "Your new plan is ready.", table: "Plan")
        : nil
    }
  }

  private func planTitle(_ context: PlanContext) -> some View {
    let plan = context.plan
    let product = plan.productCourses?.first { $0.courseId == plan.course?.courseId }
    return PageHeader(
      LocalizedStringResource("Plan", table: "Plan", comment: "Title of the Plan tab"),
      supporting: product.map { Text($0.release.label()) }
    ) {
      PlanHeaderActions(context: context)
    }
  }

  private func header(_ context: PlanContext) -> some View {
    Section {
      planTitle(context)
        .listRowSeparator(.hidden)
      PlanSummary(context: context)
        .listRowSeparator(.hidden)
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
      PlanPathSection(context: context)
    }

    if let structure {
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

/// One opening of the Plan's suggestion: whatever changes a field (put off, paged past, a refresh
/// that shows another, its sheet closed, another goal, the editor opened) ends what the opening
/// asked for. Nothing else does: the rest of the plan can change under it.
struct SuggestionOpening: Equatable {
  /// The suggestion shown.
  let item: PlanSlotItem?
  /// Its sheet: closing it ends what was asked in it.
  let inSheet: Bool
  /// The Plan's editor: the learner changes the plan by hand, and nothing lands under it.
  let editing: Bool
}

/// Main's notice above the roadmap while the plan is rebuilt for a new content country: the old plan
/// stays usable meanwhile, and a failure keeps it.
private struct PlanRebuildNotice: View {
  @Environment(LearnerSummaryStore.self) private var learner

  let goalID: String
  let failed: Bool
  /// The Plan's, above its panes; true once the new plan started again.
  let retry: VisitRequest<Bool>

  var body: some View {
    Section {
      HStack(alignment: .firstTextBaseline, spacing: 12) {
        Group {
          if failed {
            Image(systemName: "exclamationmark.triangle")
              .foregroundStyle(.warning)
          } else {
            ProgressView()
          }
        }
        .accessibilityHidden(true)

        VStack(alignment: .leading, spacing: 4) {
          title
            .typeStyle(.rowTitle)
            .foregroundStyle(Color(.foreground))

          description
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)

          if failed {
            BusyButton(isBusy: retry.isRunning, icon: .retry, action: startAgain) {
              Text("Try again", tableName: "Plan", comment: "Starts preparing the new plan again")
            }
            .buttonStyle(.outline)
            .controlSize(.small)
            .padding(.top, 8)

            if retry.outcome == false {
              FailureLine(
                message: LocalizedStringResource(
                  "That didn’t save. Try again.", table: "Plan",
                  comment: "Starting the new plan again failed")
              )
              .typeStyle(.note)
            }
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
      .noticeCard()
      .listRowSeparator(.hidden)
    }
  }

  private var title: Text {
    failed
      ? Text(
        "Your new plan couldn’t be made", tableName: "Plan")
      : Text(
        "Getting your new plan ready", tableName: "Plan")
  }

  private var description: Text {
    failed
      ? Text(
        "Your plan is as it was.", tableName: "Plan")
      : Text(
        "Keep studying this one until then.", tableName: "Plan")
  }

  private func startAgain() {
    retry.run { [learner, goalID] in
      await learner.retryRebuild(goalID: goalID)
    }
  }
}
