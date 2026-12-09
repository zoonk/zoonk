import SwiftUI

struct PlanPathSection: View {
  @Environment(PlanStore.self) private var store
  @Environment(\.isGridBlock) private var isGridBlock

  let context: PlanContext
  var course: GoalPlan.Course?
  var testRow: PlanTestRow?

  /// Main's section gap between the test's row and the path under it.
  private static let testRowGap: CGFloat = 12

  var body: some View {
    // Main's order: the test of what the learner knows heads the path in its own group, since a
    // row without a mark and the path's marked rows don't share one label edge.
    if let testRow {
      if isGridBlock {
        VStack(alignment: .leading, spacing: Self.testRowGap) {
          testSection(testRow, roomAbove: 0)
          pathSection
        }
      } else {
        // A list splits a section's spacing between its top and its bottom: none of the test's
        // leaves the path's half under it, and its title takes back the half missing above.
        testSection(testRow, roomAbove: listSectionGap / 2)
          .sectionSpacing(0)
        pathSection
      }
    } else {
      PageSection {
        rows
      } header: {
        title
      }
    }
  }

  private func testSection(_ testRow: PlanTestRow, roomAbove: CGFloat) -> some View {
    PageSection {
      testRow
    } header: {
      title.padding(.top, roomAbove)
    }
  }

  private var pathSection: some View {
    PageSection {
      rows
    } header: {
      EmptyView()
    }
  }

  private var title: some View {
    SectionTitle(
      Text("Your path", tableName: "Plan", comment: "Section of the plan's phases and chapters"))
  }

  @ViewBuilder private var rows: some View {
    if context.goal.kind == .language,
      let alphabet = store.languageUnits(goalId: context.goal.id).value?.alphabet
    {
      PlanAlphabetRow(alphabet: alphabet, goalId: context.goal.id, skip: context.alphabetSkip)
    }

    PlanPathRows(context: context)

    if let course {
      PageLink(route: .course(courseId: course.courseId, title: course.title)) {
        PlanPathLink(systemImage: "books.vertical") {
          Text(
            "See the full course", tableName: "Plan",
            comment: "Opens the Library course the plan is built from")
        }
      }
    }
  }
}

/// Main's `PendingRedoSection`: the lessons the learner asked to redo, each on the day it comes.
struct PlanPendingRedoSection: View {
  let plan: GoalPlan

  var body: some View {
    if let redos = plan.pendingRedos, !redos.isEmpty {
      PageSection {
        ForEach(redos) { redo in
          PlanMarkedRow(
            title: Text(verbatim: redo.lessonTitle),
            when: redo.date.map { PlanWhen.near($0, today: plan.today) }
          ) {
            Image(systemName: "arrow.counterclockwise")
              .foregroundStyle(Color(.foreground))
              .accessibilityLabel(Text("Redo", tableName: "Tutor"))
          }
        }
      } header: {
        SectionTitle(Text("Lessons to redo", tableName: "Plan"))
      }
    }
  }
}

struct PlanPathRows: View {
  @Environment(\.stacksContent) private var isStacked
  @ScaledMetric(relativeTo: .body) private var markWidth = MarkColumnMetrics.width

  let context: PlanContext

  var body: some View {
    let phases = context.plan.phases
    let open =
      (phases.first { phase in phase.chapters.contains { $0.state == .current } }
      ?? phases.first { $0.state == .current })?.index
    let beforeFinish = phases.filter { $0.kind != .afterExam }
    let afterFinish = phases.filter { $0.kind == .afterExam }
    let rail = PathRail(phases: phases)
    let separatorStart = isStacked ? 0 : markWidth + MarkColumnMetrics.gap

    Group {
      rows(beforeFinish: beforeFinish, afterFinish: afterFinish, open: open, rail: rail)
    }
    .alignmentGuide(.rowSeparatorStart) {
      $0[explicit: .rowSeparatorStart] ?? separatorStart
    }
    .railPath()
    // As main's path: once a phase opens, every row keeps the chevron's column.
    .keepsChevronColumn(phases.contains(where: \.opens))
  }

  @ViewBuilder
  private func rows(
    beforeFinish: [PlanPhase], afterFinish: [PlanPhase], open: Int?, rail: PathRail
  ) -> some View {
    ForEach(Array(beforeFinish.enumerated()), id: \.element.id) { position, phase in
      PlanPhaseRow(
        context: context, phase: phase, isOpen: phase.index == open, rail: rail.state(phase),
        edge: position == 0 ? .start : nil)
    }

    // The goal's flag ends the line, unless what comes after the exam goes on from it.
    finishRow.railNode(
      context.plan.status?.kind == .finished ? .walked : .ahead,
      edge: beforeFinish.isEmpty ? .start : afterFinish.isEmpty ? .end : nil)

    ForEach(Array(afterFinish.enumerated()), id: \.element.id) { position, phase in
      PlanPhaseRow(
        context: context, phase: phase, isOpen: phase.index == open, rail: rail.state(phase),
        edge: position == afterFinish.count - 1 ? .end : nil)
    }
  }

  @ViewBuilder private var finishRow: some View {
    let row = PlanMarkedRow(title: Text(context.goal.displayName), when: planFinish(context)) {
      Image(systemName: "flag")
    }
    if context.goal.kind == .exam {
      PlanRouteLink(route: .exam()) { row }
    } else {
      row
    }
  }
}

extension PlanPhase {
  var hasPhaseTopics: Bool {
    chapters.contains { !$0.isWritingAhead } || !leftOutTopics.isEmpty
  }

  /// Whether its row opens what's in it, rather than only naming the phase.
  var opens: Bool {
    hasPhaseTopics || checkpoint != nil || mocks.nextDate != nil
  }

  var mark: StatusMark.Status {
    switch state {
    case .done: .done
    case .current: .currentPhase
    case .leftOut, .unfinished, .upcoming: .todo
    }
  }
}

private struct PlanPhaseRow: View {
  @Environment(PlanStore.self) private var store

  let context: PlanContext
  let phase: PlanPhase
  let isOpen: Bool
  let rail: RailState
  let edge: RailEdge?

  private var disclosure: PlanStore.PhaseDisclosure {
    store.phaseDisclosure(goalId: context.goal.id, phase: phase.index)
  }

  private var isExpanded: Bool { disclosure.isExpanded ?? isOpen }

  private var expansion: Binding<Bool> {
    Binding {
      isExpanded
    } set: { isExpanded in
      store.setPhaseDisclosure(goalId: context.goal.id, phase: phase.index) {
        $0.isExpanded = isExpanded
      }
    }
  }

  var body: some View {
    if let own = ownChapter, let chapterId = own.chapterId {
      PlanRouteLink(
        route: context.goal.kind == .language
          ? .languageUnit(chapterId: chapterId) : .chapter(chapterId: chapterId)
      ) {
        // The left-out row under it says what this phase's line would.
        header(next: own.state == .current, foldsLeftOut: true)
      }
      .currentRow(own.state == .current, keepsSeparators: true)

      // What follows the phase's own row sits on the rail, as its row does.
      let eventRail = edge == .end ? nil : rail == .walked ? RailState.walked : .ahead

      leftOutRows
        .railNode(eventRail)

      if isOpen {
        events(rail: eventRail)
      }
    } else if !phase.opens {
      header(next: false)
    } else {
      // Its chapters sit on the rail through its node, the line walked down to the next one.
      let inner = edge == .end ? nil : rail

      DisclosureGroup(isExpanded: expansion) {
        chapterRows(rail: inner)
        leftOutRows
          .railNode(inner?.under)
        events(rail: inner?.under)
      } label: {
        // Open, a phase named like one of its chapters goes by its place, so the two rows don't read
        // the same; the current phase keeps its name, as main's does.
        header(
          next: false,
          byPlace: isExpanded && phase.state != .current && phase.milestone == nil
            && phase.chapters.contains { Self.isSameName($0.title, phase.title) },
          rail: isExpanded && rail == .place ? .walked : rail)
      }
      .disclosureGroupStyle(.foldOnRail)
    }
  }

  @ViewBuilder
  private func chapterRows(rail: RailState?) -> some View {
    let rows = phase.chapters.filter { !$0.isWritingAhead }
    let window = planChapterWindow(states: rows.map(\.state))
    let hidden = rows.count - window.count

    let showsAll = disclosure.showsAllChapters

    ForEach(showsAll ? rows : Array(rows[window])) { chapter in
      PlanChapterRow(context: context, chapter: chapter, rail: rail?.chapter(chapter.state))

      if let call = chapter.unitCall {
        PlanUnitCallRow(call: call, context: context)
          .railNode(rail?.unitCall(chapter.state))
      }
    }

    if hidden > 0 {
      MoreRowsFold(
        words: foldLabel(hidden: hidden, showsAll: showsAll),
        isUnfolded: Binding {
          showsAll
        } set: { shows in
          store.setPhaseDisclosure(goalId: context.goal.id, phase: phase.index) {
            $0.showsAllChapters = shows
          }
        }
      )
      .railNode(rail?.under, hasNode: false)
    }
  }

  private var leftOutRows: some View {
    LeftOutTopicsRows(
      names: phase.leftOutTopics,
      isUnfolded: Binding {
        disclosure.showsLeftOut
      } set: { shows in
        store.setPhaseDisclosure(goalId: context.goal.id, phase: phase.index) {
          $0.showsLeftOut = shows
        }
      })
  }

  private func foldLabel(hidden: Int, showsAll: Bool) -> Text {
    switch (context.goal.kind == .language, showsAll) {
    case (true, true):
      Text("Show fewer units", tableName: "Plan")
    case (true, false):
      Text("\(hidden) more units", tableName: "Plan")
    case (false, true):
      Text(
        "Show fewer chapters", tableName: "Plan",
        comment: "Folds a phase's chapters back to the ones around the next")
    case (false, false):
      Text(
        "\(hidden) more chapters", tableName: "Plan",
        comment: "Shows the phase's chapters left out around the next one")
    }
  }

  /// `rail`: the line through these rows where they sit on the path's own rail. The next mock and
  /// the Trickster come in the order the learner meets them.
  @ViewBuilder
  private func events(rail: RailState?) -> some View {
    if phase.tricksterBeforeMock {
      checkpointRow(rail: rail)
      mockRows(rail: rail)
    } else {
      mockRows(rail: rail)
      checkpointRow(rail: rail)
    }
  }

  @ViewBuilder
  private func mockRows(rail: RailState?) -> some View {
    if let date = phase.mocks.nextDate {
      let funded = context.plan.fundedMocks?.first { $0.scheduledFor == date }
      let itemId = phase.mocks.nextPlanItemId ?? funded?.id
      let row = ListRow(
        Text("Mock exam", tableName: "Today"),
        description: funded?.minutes.flatMap {
          $0 > 0 ? Text(verbatim: studyDuration(minutes: Int($0.rounded()))) : nil
        }
      ) {
        KindMark(kind: .mock)
      } trailing: {
        Text(verbatim: PlanDate.text(date, today: context.plan.today))
      }
      if let itemId {
        PlanRouteLink(route: .challenge(planItemId: itemId)) { row }
          .railNode(rail)
        if funded == nil || funded?.status == "todo" {
          MockScheduleLink(planItemId: itemId, today: context.plan.today, isRow: true) {
            context.show(.mockSchedule(itemId))
          }
          .railNode(rail, hasNode: false)
        }
      } else if context.goal.kind == .exam {
        PlanRouteLink(route: .exam()) { row }
          .railNode(rail)
      } else {
        row
          .railNode(rail)
      }
    }
  }

  @ViewBuilder
  private func checkpointRow(rail: RailState?) -> some View {
    if let checkpoint = phase.checkpoint {
      PlanCheckpointRow(
        checkpoint: checkpoint, phase: phase, isLanguage: context.goal.kind == .language,
        isPaused: context.isPaused, plan: context.plan
      )
      .railNode(rail)
    }
  }

  /// The phase's own chapter: a language's unit, or a course's chapter the phase is named after.
  /// Lessons still being written for it don't count as another chapter.
  private var ownChapter: PlanChapter? {
    let rows = phase.chapters.filter { !$0.writing || $0.far }

    guard rows.count == 1, let only = rows.first, only.chapterId != nil,
      Self.isSameName(only.title, phase.title)
    else {
      return nil
    }

    return only
  }

  private static func isSameName(_ first: String, _ second: String) -> Bool {
    first.compare(second, options: [.caseInsensitive, .diacriticInsensitive, .widthInsensitive])
      == .orderedSame
  }

  private func header(
    next: Bool, byPlace: Bool = false, foldsLeftOut: Bool = false, rail: RailState? = nil
  ) -> some View {
    PlanPhaseLabel(
      context: context, phase: phase,
      description: foldsLeftOut && phase.outOfPlan == .topics(phase.leftOutTopics.count)
        ? nil : meta,
      next: next, byPlace: byPlace, rail: (rail ?? self.rail, edge))
  }

  private var meta: Text? {
    switch phase.outOfPlan {
    case .notInPlan:
      return nil
    case .lessons(let count):
      return Text(
        "\(count) lessons not studied", tableName: "Plan",
        comment: "A phase the date passed with lessons not studied")
    case .topics(let count):
      // Open, the fold among its rows says it.
      return isExpanded ? nil : leftOutTopicsLine(count)
    case .challenge, .noTimeForChallenge:
      return context.goal.kind == .language
        ? Text(
          "The call isn't in your plan", tableName: "Plan",
          comment: "A language phase whose closing call has no day in the plan")
        : Text(
          "The Trickster isn't in your plan", tableName: "Plan",
          comment:
            "A phase whose closing challenge has no day in the plan. The Trickster is the name of the challenge's character"
        )
    case nil:
      return phase.state == .current && !isOpen ? resumes : nil
    }
  }

  /// When its lessons continue; nothing while they're being written, which the learner can't act on.
  private var resumes: Text? {
    guard !context.isPaused, phase.lessonsDone < phase.lessonsTotal,
      let next = phase.chapters.filter({ $0.state != .done }).compactMap(\.nextDate).min()
    else {
      return nil
    }

    return next == context.plan.today
      ? Text(
        "Continues today", tableName: "Plan", comment: "When the current phase's lessons continue")
      : Text(
        "Continues \(PlanDate.text(next, today: context.plan.today))", tableName: "Plan",
        comment: "When the current phase's lessons continue; the argument is a date like 'May 5'")
  }
}

/// A phase's row on the path: its mark, what the learner can do once it's done (else its name)
/// over a line, and when it ends.
struct PlanPhaseLabel: View {
  @Environment(\.legibilityWeight) private var legibilityWeight

  let context: PlanContext
  let phase: PlanPhase
  var description: Text?
  var next = false
  /// "Phase 2", for a phase named like one of the chapters under it.
  var byPlace = false
  /// Its node on the path's rail, else its status mark.
  var rail: (state: RailState, edge: RailEdge?)?
  /// A new plan's reveal names its phases without their dates.
  var showsEnd = true

  var body: some View {
    let reason =
      phase.outOfPlan == .notInPlan
      ? planOutsideReason(phase.notPlannedReason, module: context.goal.kind != .exam) : nil
    // Main's `PhaseLeftOut`: the skipped mark says a phase the learner knows or took out; only time
    // is said in words.
    let shownReason = phase.notPlannedReason == "time" ? reason : nil
    let title = Text(byPlace ? phase.placeName : phase.label)
      .typeWeight(.medium, legibility: legibilityWeight)
      .foregroundStyle(
        phase.state == .done || phase.state == .leftOut ? Color.mutedForeground : Color(.foreground)
      )

    ListRow(title, description: shownReason ?? description, stackedLeadingSpacing: 4) {
      if rail != nil {
        PhaseNode(state: phase.state)
      } else {
        StatusMark(status: next ? .next : phase.mark)
      }
    } trailing: {
      end?.when
        .accessibilityHidden(true)
    }
    .railNode(rail?.state, edge: rail?.edge)
    .accessibilityElement(children: .combine)
    .accessibilityLabel { label in
      label

      if shownReason == nil, let reason {
        reason
      }
    }
    .accessibilityValue(Text(verbatim: spokenState))
  }

  private var end: PhaseEnd? {
    context.isPaused || !showsEnd ? nil : context.plan.phaseEnd(phase)
  }

  /// "You are here" on the current phase, then its end.
  private var spokenState: String {
    let here =
      phase.state == .current
      ? String(
        localized: "You are here", table: "Plan", comment: "Spoken on the learner's current phase")
      : nil

    return [here, end?.spoken].compactMap(\.self).joined(separator: ", ")
  }
}

struct PlanChapterRow: View {
  let context: PlanContext
  let chapter: PlanChapter
  /// A new plan's path only says what's there: none of its chapters opens.
  var opens = true
  /// Its mark on the path's rail, else none.
  var rail: RailState?

  var body: some View {
    row
      .railNode(rail, hasNode: !isNode)
  }

  /// A chapter still to come that its mark needn't say anything about: a dot the line runs through.
  private var isNode: Bool {
    rail != nil && PlanChapterMark.isPlain(chapter, status: mark)
  }

  @ViewBuilder private var row: some View {
    if !opens {
      content
    } else if let chapterId = chapter.chapterId {
      PlanRouteLink(route: route(chapterId)) {
        content
      }
      .currentRow(chapter.state == .current, keepsSeparators: true)
    } else if chapter.far, let skillId = chapter.skillId {
      // Past the weeks the plan writes ahead: its outline is the learner's to ask for.
      Button {
        context.show(
          .farTopic(
            skillId: skillId, title: chapter.title, lessons: chapter.lessonsTotal,
            start: chapter.nextDate))
      } label: {
        content
          .disclosureChevron()
          .paddedAsDividedRow()
      }
      .padsItselfAsDividedRow()
    } else {
      content
    }
  }

  var titleColor: Color {
    chapter.writing ? .mutedForeground : Color(.foreground)
  }

  private var content: some View {
    ListRow(title.foregroundStyle(titleColor)) {
      PlanChapterMark(chapter: chapter, status: mark, isNode: isNode)
    } trailing: {
    }
    .accessibilityElement(children: .combine)
    .accessibilityLabel { label in
      if let markWords {
        Text(markWords)
      }

      label

      if let spokenNote {
        spokenNote
      }
    }
  }

  /// What the mark says, read before the title: the row has no count.
  private var markWords: LocalizedStringResource? {
    switch mark {
    case .next:
      LocalizedStringResource(
        "chapterMarkNext", defaultValue: "Up next", table: "Plan",
        comment: "Spoken on the path's next chapter, before its title")
    case .done:
      LocalizedStringResource(
        "chapterMarkDone", defaultValue: "Done", table: "Plan",
        comment: "[completion-status] Spoken on a done chapter, before its title")
    case .skipped:
      LocalizedStringResource(
        "chapterMarkSkipped", defaultValue: "Skipped", table: "Plan",
        comment: "[item-status] Spoken on a chapter the learner already knew, before its title")
    case .todo where chapter.lessonsDone > 0 && chapter.lessonsTotal > 0 && !chapter.writing:
      LocalizedStringResource(
        "\(chapter.lessonsDone) of \(chapter.lessonsTotal) lessons done", table: "Plan",
        locale: .appLanguage, comment: "Spoken on a started chapter, before its title")
    case .todo, .currentPhase, .skippedBlock:
      nil
    }
  }

  private var title: Text {
    Text(verbatim: chapter.shownTitle)
  }

  /// What its mark says that no other words do; its skipped mark is spoken as `markWords`.
  private var spokenNote: Text? {
    if chapter.deeper && chapter.state == .upcoming && !chapter.writing {
      return Text(
        "More on an earlier topic", tableName: "Plan",
        comment: "A chapter that goes further into an earlier one")
    }

    if chapter.chapterId == nil, chapter.far || chapter.writing {
      return planNotReadyLine(
        lessons: chapter.lessonsTotal, start: chapter.nextDate, today: context.plan.today)
    }

    return nil
  }

  private var mark: StatusMark.Status {
    if chapter.isSkipped {
      return .skipped
    }

    switch chapter.state {
    case .done: return .done
    case .current: return .next
    case .upcoming: return .todo
    }
  }

  private func route(_ chapterId: String) -> AppRoute {
    context.goal.kind == .language
      ? .languageUnit(chapterId: chapterId) : .chapter(chapterId: chapterId)
  }
}

/// Main's `ChapterRowMark`: what a chapter's row says by its mark, where it once said it in a line:
/// being written (a spinner), more on an earlier topic (the review mark), part done (a ring).
private struct PlanChapterMark: View {
  let chapter: PlanChapter
  let status: StatusMark.Status
  var isNode = false

  @ScaledMetric(relativeTo: .body) private var ring = 14.0

  static func isPlain(_ chapter: PlanChapter, status: StatusMark.Status) -> Bool {
    status == .todo && !chapter.writing && !chapter.deeper && chapter.lessonsDone == 0
  }

  var body: some View {
    if isNode {
      ChapterNode()
    } else if chapter.writing && chapter.state != .current {
      ProgressView()
        .controlSize(.mini)
        .markColumn()
        .accessibilityHidden(true)
    } else if chapter.deeper && chapter.state == .upcoming {
      KindMark(kind: .review)
        .accessibilityHidden(true)
    } else if status == .todo && chapter.lessonsDone > 0 && chapter.lessonsTotal > 0 {
      GoalRing(share: Double(chapter.lessonsDone) / Double(chapter.lessonsTotal), size: ring) {}
        .markColumn()
        .accessibilityHidden(true)
    } else {
      StatusMark(status: status)
    }
  }
}

private struct PlanCheckpointRow: View {
  let checkpoint: PlanPhase.Checkpoint
  let phase: PlanPhase
  let isLanguage: Bool
  let isPaused: Bool
  let plan: GoalPlan

  var body: some View {
    let label = PlanChallengeLabel(when: when, isLanguage: isLanguage)

    if let planItemId = checkpoint.planItemId {
      PlanRouteLink(route: .challenge(planItemId: planItemId)) {
        label
      }
    } else {
      label
    }
  }

  private var when: PlanWhen? {
    if checkpoint.state == .done {
      return .words(Text("Won", tableName: "Plan", comment: "A phase challenge the learner won"))
    }

    // A paused plan has nothing planned until the learner resumes, as its phases' ends.
    return isPaused ? nil : checkpoint.when(in: plan, phase: phase)
  }
}

extension PlanPhase.Checkpoint {
  /// When it comes. Dated today, the next session is today's, which may already be under way. One
  /// whose phase's work has no day yet comes later, and its day is said as its phase's end is, by
  /// its month or year once that's all the plan knows.
  func when(in plan: GoalPlan, phase: PlanPhase) -> PlanWhen? {
    if later == true {
      return .words(Text(verbatim: PhaseEnd.later.shown))
    }

    switch when {
    case .nextSession where date == plan.today:
      return .words(Text("Today", tableName: "Plan", comment: "When the phase's challenge comes"))
    case .nextSession:
      return .words(
        Text(
          "Next time", tableName: "Plan",
          comment: "When the phase's challenge comes: the next time the learner studies")
      )
    case .date, .queued:
      return date.map { date in
        .date(
          PlanDate.estimateText(
            date, today: plan.today, grain: plan.phaseGrain(date, phase: phase)))
      }
    }
  }
}

/// When something on the path comes: a date in the data face, like the phases' ends beside it, and
/// words in the text face at the date's size.
enum PlanWhen: View {
  case date(Text)
  case words(Text)

  var body: some View {
    switch self {
    case .date(let text): text.typeStyle(.data).layoutRole(.date)
    case .words(let text): text.typeStyle(.meta).layoutRole(.words)
    }
  }

  var text: Text {
    switch self {
    case .date(let text), .words(let text): text
    }
  }
}

extension PlanWhen {
  /// A day the plan holds soon: "Today" and "Tomorrow" in words, its date after that.
  static func near(_ day: String, today: String) -> PlanWhen {
    switch PlanDate.days(from: today, to: day) {
    case ...0: .words(Text("Today", tableName: "Tutor"))
    case 1: .words(Text("Tomorrow", tableName: "Tutor"))
    default: .date(Text(verbatim: PlanDate.text(day, today: today)))
    }
  }
}

extension PlanDate {
  static func estimate(_ isoDate: String, today: String, month: Bool = false) -> (
    text: String, spoken: String
  ) {
    estimate(isoDate, today: today, grain: month ? .month : .day)
  }

  static func estimate(_ isoDate: String, today: String, grain: DateGrain) -> (
    text: String, spoken: String
  ) {
    let date = text(isoDate, today: today, grain: grain)

    let spoken =
      switch grain {
      case .day:
        String(
          localized: "About \(date)", table: "Plan",
          comment:
            "[date-estimate] An estimated day, read aloud; the argument is a day like 'Nov 20'")
      case .month:
        String(
          localized: LocalizedStringResource(
            "aboutMonth", defaultValue: "About \(date)", table: "Plan",
            comment:
              "[month-estimate] An estimated month, read aloud; the argument is a month like 'May 2027'"
          ))
      case .year:
        String(
          localized: LocalizedStringResource(
            "aboutYear", defaultValue: "About \(date)", table: "Plan",
            comment:
              "[year-estimate] An estimated year, read aloud; the argument is a year like '2031'"))
      }

    return (date, spoken)
  }

  static func estimateText(_ isoDate: String, today: String, month: Bool = false) -> Text {
    estimateText(isoDate, today: today, grain: month ? .month : .day)
  }

  static func estimateText(_ isoDate: String, today: String, grain: DateGrain) -> Text {
    let date = estimate(isoDate, today: today, grain: grain)
    return Text(verbatim: date.text).accessibilityLabel(Text(verbatim: date.spoken))
  }
}

struct PlanSyllabusSection: View {
  /// The rows' width, which decides their columns, so each heading sits over its own.
  @State private var rowWidth: CGFloat = 0

  let goalKind: LearnerGoal.Kind
  let syllabus: GoalSyllabus

  var body: some View {
    let isExam = goalKind == .exam

    PageSection {
      SharedExamsNote(exams: syllabus.sharedExams)

      // Main's groups: the notice's in its order, then the optional study.
      ForEach(syllabus.subjectGroups) { group in
        if group.extra {
          SectionLabel(Text(syllabus.extraLabel))
            .listRowSeparator(.hidden)
        } else if let name = group.name {
          SectionLabel(Text(name))
            .listRowSeparator(.hidden)
        }

        ForEach(group.subjects) { subject in
          PageLink(route: .subject(subjectKey: subject.key)) {
            SyllabusSubjectRow(
              subject: subject, isExam: isExam, sharedExams: syllabus.sharedExams(of: subject),
              width: $rowWidth)
          }
        }
      }
    } header: {
      SectionTitle(
        isExam
          ? Text("Subjects", tableName: "Plan", comment: "Section of an exam's subjects")
          : Text("Modules", tableName: "Plan", comment: "Section of a plan's modules")
      ) {
        // An exam's bar is one fill, which needs no key.
        if !isExam {
          CoverageLegend()
        }
      }
    } footer: {
      SectionFooter {
        SyllabusSources(syllabus: syllabus)
      }
    }
  }
}

/// Main's quiet "Sources": where the subjects' question counts and the course's weights come from,
/// for the learner who wants to check.
private struct SyllabusSources: View {
  let syllabus: GoalSyllabus

  var body: some View {
    if syllabus.questionsSource != nil || syllabus.courseWeights?.source != nil {
      QuietDisclosure(label: Text("Sources", tableName: "Plan")) {
        VStack(alignment: .leading, spacing: 8) {
          if let source = syllabus.questionsSource {
            QuestionsSourceText(edition: source.edition, url: source.url)
          }

          if let weights = syllabus.courseWeights {
            CourseWeightsText(subjects: syllabus.subjects, weights: weights)
          }
        }
        .tint(.mutedForeground)
      }
    }
  }
}

/// Main's `CourseWeightsNote`: how the learner's course weighs the exam's parts, which the plan's
/// time follows, its source linked.
private struct CourseWeightsText: View {
  let subjects: [SyllabusSubject]
  let weights: GoalSyllabus.CourseWeights

  var body: some View {
    if let sentence {
      Text(sentence)
    }
  }

  private var sentence: AttributedString? {
    guard let source = weights.source, let url = URL(string: source.url) else {
      return nil
    }

    let publisher = sourceHost(url)
    let lightest = weights.subjects.map(\.weight).min() ?? 0
    let heavier = weights.subjects.filter { $0.weight > lightest }.map { part in
      subjects.first { $0.name == part.name }?.shortName ?? part.name
    }
    let sentence =
      heavier.isEmpty
      ? String(
        localized:
          "\(weights.course) at \(weights.institution) counts every part of the exam the same. Weights from \(publisher).",
        table: "Plan",
        comment:
          "How the learner's course weighs an exam's parts, all the same; the last argument is the source's site"
      )
      : String(
        localized:
          "\(weights.course) at \(weights.institution) counts \(heavier.formatted(.list(type: .and))) more, so your plan gives them more of your time. Weights from \(publisher).",
        table: "Plan",
        comment:
          "How the learner's course weighs an exam's parts: the ones counted more; the last argument is the source's site"
      )

    return linkingSource(sentence, publisher: publisher, url: url)
  }
}

/// Main's `PlanChoiceLine`: which option of an exam's choice the plan follows, with Change as a
/// link at its end.
struct PlanChoiceLine: View {
  let line: String
  let change: () -> Void

  var body: some View {
    SentenceWithAction(
      AttributedString(line),
      action: String(
        localized: "Change", table: "Plan",
        comment: "Opens the plan's settings to change what the line before it says"),
      separator: "\u{00A0}· ", perform: change
    )
    .typeStyle(.body)
    .foregroundStyle(.mutedForeground)
    .listRowSeparator(.hidden)
  }
}

/// Phones list the study places nowhere else, so the Plan's "More" leads to the lessons saved and
/// already done and to the chapters' mind maps, drawn as its other places are.
struct PlanStudyPlaceRows: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(\.tabBarPlacement) private var tabBarPlacement

  var body: some View {
    if tabBarPlacement?.listsStudyPlaces != true, let places = learner.summary.value?.places {
      if places.savedLessons {
        PageLink(route: .savedLessons) {
          ListRow(Text("Saved lessons", tableName: "Plan")) {
            Image(systemName: AppTab.savedLessons.systemImage)
          }
        }
      }

      if places.completedLessons {
        PageLink(route: .completedLessons) {
          ListRow(
            Text(
              "Completed lessons", tableName: "Plan",
              comment: "Opens the page of the lessons the learner finished")
          ) {
            Image(systemName: AppTab.completedLessons.systemImage)
          }
        }
      }

      if places.mindMaps {
        PageLink(route: .mindMaps()) {
          ListRow(Text("Mind maps", tableName: "Plan", comment: "Opens the goal's mind maps")) {
            Image(systemName: LearnKind.mindMap.systemImage)
          }
        }
      }
    }
  }
}

/// Main's `PathLinkRow`: a quiet way out of the path, in the secondary color.
struct PlanPathLink: View {
  let systemImage: String
  @ViewBuilder let title: Text

  var body: some View {
    ListRow(title.foregroundStyle(.mutedForeground)) {
      Image(systemName: systemImage)
        .imageScale(.small)
    }
  }
}

struct SyllabusSubjectRow: View {
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight
  @Environment(\.stacksContent) private var isStacked

  let subject: SyllabusSubject
  let isExam: Bool
  var sharedExams: [GoalSyllabus.SharedExam] = []
  /// The row's own width, which its section's headings follow.
  @Binding var width: CGFloat

  /// Main's container widths: a wider bar from 32rem, the question count too from 42rem.
  private static let wideFrom: CGFloat = 512
  private static let questionsFrom: CGFloat = 672
  private static let questionsWidth: CGFloat = 104
  private static let columnGap: CGFloat = 14

  /// Main's `minmax(5rem, 40%)` beside the name, then up to 14rem.
  private static func barWidth(_ width: CGFloat) -> CGFloat {
    width < wideFrom ? max(80, width * 0.4) : 224
  }

  /// As wide as the widest share, so every subject's bar ends on one edge.
  private static func shareWidth(dynamicTypeSize: DynamicTypeSize, legibility: LegibilityWeight?)
    -> CGFloat
  {
    TypeStyle.data.width(
      of: 1.0.formatted(.percent.precision(.fractionLength(0)).locale(.appLanguage)),
      dynamicTypeSize: dynamicTypeSize, legibility: legibility)
  }

  var body: some View {
    let share = isExam ? (subject.preparation ?? 0) : subject.lessonShare
    // The exam doesn't test its optional study, so its row counts lessons where others measure.
    let measured = subject.notPlannedReason == nil && !subject.isExtra
    let shownShare = subject.isExtra ? nil : (measured ? share : subject.preparation)
    let shareWidth = Self.shareWidth(dynamicTypeSize: dynamicTypeSize, legibility: legibilityWeight)

    // Main's one line a subject: its name, then its bar, so the bars sort the subjects by eye.
    RowLayout {
    } words: {
      if isStacked || dynamicTypeSize.isAccessibilitySize {
        VStack(alignment: .leading, spacing: 6) {
          name
          meter(measured: measured)
        }
      } else {
        HStack(spacing: Self.columnGap) {
          name
            .frame(maxWidth: .infinity, alignment: .leading)

          if width >= Self.questionsFrom {
            questions
              .frame(width: Self.questionsWidth, alignment: .trailing)
          }

          meter(measured: measured)
            .frame(width: Self.barWidth(width))
            .padding(.trailing, shownShare == nil ? shareWidth : 0)
        }
      }
    } value: {
      if let shownShare {
        Text(shownShare, format: .percent.precision(.fractionLength(0)))
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
          // Side by side, every share as wide as the widest, so the bars end on one edge; stacked
          // under the words, on their edge.
          .frame(
            minWidth: isStacked ? nil : shareWidth,
            alignment: .trailing)
      }
    }
    .onGeometryChange(for: CGFloat.self) {
      $0.size.width
    } action: {
      width = $0
    }
    .accessibilityElement(children: .combine)
  }

  /// How far into the subject. One the plan leaves out is an empty dashed track, as the phases the
  /// time can't reach are, its reason said aloud; the optional study counts its lessons.
  @ViewBuilder private func meter(measured: Bool) -> some View {
    if measured {
      bar
    } else if subject.notPlannedReason != nil {
      MeterParts(parts: [MeterParts.Part(fill: .dashed)])
        .layoutPart(.note, words: false)
        .accessibilityRepresentation {
          planOutsideReason(subject.notPlannedReason, module: !isExam)
        }
    } else {
      Text("\(subject.lessonsDone) of \(subject.lessonsTotal) lessons", tableName: "Plan")
        .typeStyle(.meta)
        .foregroundStyle(.mutedForeground)
        .frame(maxWidth: .infinity, alignment: .leading)
        .layoutPart(.note)
    }
  }

  /// Main's subject bar: an exam's preparation, else the lessons studied and those already known.
  @ViewBuilder private var bar: some View {
    Group {
      if isExam {
        Meter(value: subject.preparation ?? 0, fill: .success)
          .accessibilityHidden(true)
      } else {
        CoverageBar(studied: subject.coverage.studied, known: subject.coverage.known)
      }
    }
    .layoutPart(.note, words: false)
  }

  /// Its name, the other exams that share it, and why it isn't in the plan.
  private var name: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(subject.shortName)
        .typeStyle(.rowTitle)
        .foregroundStyle(
          subject.notPlannedReason == nil ? Color(.foreground) : .mutedForeground
        )
        .layoutPart(.label, text: Text(subject.shortName))

      AlsoInExams(exams: sharedExams)

      if !subject.leftOutTopics.isEmpty {
        // The mark beside the words, not inside them, so the line measures as text.
        HStack(alignment: .firstTextBaseline, spacing: 4) {
          Image(systemName: "minus.circle")
            .foregroundStyle(.mutedForeground.opacity(0.7))
            .accessibilityHidden(true)
          leftOutTopicsText(subject.leftOutTopics.count)
            .foregroundStyle(.mutedForeground)
            .layoutPart(.note)
        }
        .typeStyle(.meta)
      }
    }
  }

  @ViewBuilder private var questions: some View {
    if let count = subject.questions, count > 0 {
      Text(
        "\(count) questions", tableName: "Plan",
        comment: "[assessment-count] How many questions a subject has on the exam."
      )
      .typeStyle(.data)
      .foregroundStyle(.mutedForeground)
      .lineLimit(1)
    }
  }
}

/// A path topic whose lessons aren't ready: how many it has and when it starts, else "Not ready
/// yet".
func planNotReadyLine(lessons: Int, start: String?, today: String) -> Text {
  guard lessons > 0, start != nil,
    let line = farTopicLine(lessons: lessons, start: start, today: today)
  else {
    return notReadyYet
  }

  return line
}

/// Main's `useWritingLine`: a topic not written yet, a far one by its lessons and start, any other
/// "Not ready yet".
func writingLine(far: Bool, lessons: Int?, start: String?, today: String) -> Text? {
  far ? farTopicLine(lessons: lessons, start: start, today: today) : notReadyYet
}

private var notReadyYet: Text {
  Text(
    "Not ready yet", tableName: "Plan", comment: "[topic-status] A topic whose lessons aren't ready"
  )
}

/// Main's `useFarTopicLine`: a far topic's lessons and when it starts (its day this month, else
/// its month); either alone when the other isn't known.
func farTopicLine(lessons: Int?, start: String?, today: String) -> Text? {
  let inMonth = start.map { $0.prefix(7) == today.prefix(7) } ?? false

  switch (lessons, start) {
  case (nil, nil):
    return nil
  case (nil, let start?) where inMonth:
    return Text(
      "Starts \(PlanDate.text(start, today: today))", tableName: "Plan",
      comment: "When a topic not ready yet starts: its day, like 'May 5'")
  case (nil, let start?):
    return Text(
      "Starts in \(PlanDate.monthText(start, today: today))", tableName: "Plan",
      comment: "When a topic not ready yet starts: its month, like 'January'")
  case (let lessons?, nil):
    return Text("\(lessons) lessons", tableName: "Plan", comment: "How many lessons a chapter has")
  case (let lessons?, let start?) where inMonth:
    return Text(
      "\(lessons) lessons\u{00A0}· starts \(PlanDate.text(start, today: today))", tableName: "Plan",
      comment: "A topic not ready yet: its lessons and the day they start, like 'May 5'")
  case (let lessons?, let start?):
    return Text(
      "\(lessons) lessons\u{00A0}· starts in \(PlanDate.monthText(start, today: today))",
      tableName: "Plan",
      comment: "A topic not ready yet: its lessons and the month they start, like 'January'")
  }
}

/// Mirrors main's `getChapterWindow`: four chapters from the one before the next.
func planChapterWindow(states: [PlanChapter.State]) -> Range<Int> {
  let shown = 4
  let focus = states.firstIndex(of: .current) ?? states.firstIndex { $0 != .done } ?? -1
  let start = max(0, min(max(0, focus - 1), states.count - shown))

  return start..<min(states.count, start + shown)
}

/// A path row with a mark and its date: the goal's finish, a mock exam, a review.
struct PlanMarkedRow<Mark: View>: View {
  let title: Text
  let when: PlanWhen?
  @ViewBuilder let mark: Mark

  var body: some View {
    ListRow(title) {
      mark
    } trailing: {
      when
    }
    .accessibilityElement(children: .combine)
  }
}

/// Main's `PhaseCheckpointMark`: what ends a phase, a call for a language (the conversation mark
/// every call wears) and the Trickster's face otherwise.
struct PhaseCheckpointMark: View {
  let isLanguage: Bool

  @ScaledMetric(relativeTo: .body) private var faceSize = 20.0

  var body: some View {
    Group {
      if isLanguage {
        KindMark(kind: .conversation)
      } else {
        TricksterCharacter(faceOnly: true)
          .frame(width: faceSize, height: faceSize)
      }
    }
    .accessibilityHidden(true)
  }
}

struct PlanChallengeLabel: View {
  let when: PlanWhen?
  let isLanguage: Bool

  var body: some View {
    ListRow(name) {
      PhaseCheckpointMark(isLanguage: isLanguage)
    } trailing: {
      when
    }
  }

  private var name: Text {
    isLanguage
      ? Text("Call", tableName: "Plan", comment: "The live call that closes a language phase")
      : Text(
        "The Trickster", tableName: "Plan",
        comment: "The challenge that closes a phase, named after its character, the Trickster")
  }
}

/// `module` names what the learner took out as the Plan's list does: an exam's subjects, any other
/// goal's modules.
func planOutsideReason(_ reason: String?, module: Bool) -> Text {
  switch reason {
  case "skipped" where module:
    Text(
      "Not in your plan\u{00A0}· you took this module out", tableName: "Plan",
      comment:
        "Why a module or a step on the path isn't in the learner's plan: they took the module out. Said on a plan that isn't for an exam, whose list is titled \"Modules\"."
    )
  case "skipped":
    Text(
      "Not in your plan\u{00A0}· you took this subject out", tableName: "Plan",
      comment:
        "Why a topic, subject or step on the path isn't in the learner's plan: they took its subject out."
    )
  case "known":
    Text("Skipped\u{00A0}· you already know it", tableName: "Plan")
  case "pastBasics":
    Text("Skipped\u{00A0}· you already know the basics", tableName: "Plan")
  case "skippedBase":
    Text("Skipped\u{00A0}· your choice", tableName: "Plan")
  case "missing":
    Text(
      "Not ready yet", tableName: "Plan",
      comment: "[topic-status] A topic whose lessons aren't ready")
  case "time":
    Text(
      "Not in your plan\u{00A0}· other topics come first", tableName: "Plan",
      comment:
        "Why a topic, subject or step on the path isn't in the learner's plan: their study time goes to other topics first. Starts with the same words as \"Not in your plan · you took this subject out\"."
    )
  default:
    Text("Not in your plan", tableName: "Plan", comment: "A phase the plan holds nothing of")
  }
}

/// Main's name for the exam's optional study, such as its strategy: outside what the official
/// guide tests, or just optional when the exam has none.
func examExtraLabel(hasNotice: Bool, document: ExamDocument) -> String {
  guard hasNotice else {
    return String(
      localized: "Optional", table: "Plan",
      comment:
        "[plan-label] Labels an exam's optional study, such as its strategy, when the exam has no official guide"
    )
  }

  switch document {
  case .notice:
    return String(
      localized: LocalizedStringResource(
        "notInNotice", defaultValue: "Not in the official guide", table: "Plan",
        comment:
          "[public-notice] Labels an exam's optional study, such as its strategy, which the exam's public notice doesn't list"
      ))
  case .guide:
    return String(
      localized: "Not in the official guide", table: "Plan",
      comment:
        "[official-guide] Labels a language certificate's optional study, such as its strategy, which its official guide doesn't list"
    )
  }
}

/// How many topics of a module or a phase the plan's date leaves out, wherever the plan says it.
func leftOutTopicsText(_ count: Int) -> Text {
  Text(verbatim: leftOutTopicsWords(count))
}

/// Main's `LeftOutTopicsLine`: the fold's mark, then the count, under a row's name.
func leftOutTopicsLine(_ count: Int) -> Text {
  let mark = Text(Image(systemName: "minus.circle")).foregroundStyle(.mutedForeground.opacity(0.7))

  return Text("\(mark)\(Text(verbatim: " " + leftOutTopicsWords(count)))")
    .accessibilityLabel(leftOutTopicsWords(count))
}

func leftOutTopicsWords(_ count: Int) -> String {
  String(
    localized: "\(count) topics not in your plan", table: "Plan", locale: .appLanguage,
    comment:
      "Under a module or a phase of the learner's plan, and on the row that lists them: how many of its topics the plan leaves out because they don't fit before the plan's date."
  )
}

/// Main's `LeftOutTopicsRow`: the topics the plan's date leaves out of a phase or a module, folded
/// under one row that names them.
struct LeftOutTopicsRows: View {
  let names: [String]
  @Binding var isUnfolded: Bool

  var body: some View {
    if !names.isEmpty {
      FoldRow(isUnfolded: $isUnfolded) {
        ListRow(leftOutTopicsText(names.count).foregroundStyle(.mutedForeground)) {
          Image(systemName: "minus.circle")
            .foregroundStyle(.mutedForeground)
        }
      }

      if isUnfolded {
        FoldedNames(names: names)
      }
    }
  }
}

extension PlanChapter {
  /// Core leaves the title empty for lessons being written in the goal's own course.
  var shownTitle: String {
    if !skills.isEmpty {
      return String(
        localized: "\(skills.count) chapters you already know", table: "Plan",
        locale: .appLanguage)
    }

    return title.isEmpty
      ? String(
        localized: "More lessons", table: "Plan",
        comment: "A chapter whose lessons are still being written")
      : title
  }
}

/// Main's `FoldedNames`: names a fold opens to, which open nothing themselves, as one quiet list of
/// bullets hanging off the rows' title edge.
struct FoldedNames: View {
  let names: [String]

  @ScaledMetric(relativeTo: .subheadline) private var bulletWidth = 8.0
  @ScaledMetric(relativeTo: .subheadline) private var bulletGap = 6.0

  var body: some View {
    let hang = bulletWidth + bulletGap

    RowLayout(hasMark: true) {
      Color.clear.frame(width: 0, height: 0)
    } words: {
      VStack(alignment: .leading, spacing: 4) {
        ForEach(Array(names.enumerated()), id: \.offset) { _, name in
          HStack(alignment: .firstTextBaseline, spacing: bulletGap) {
            Text(verbatim: "•")
              .frame(width: bulletWidth, alignment: .leading)
              .accessibilityHidden(true)
            Text(name)
              .layoutPart(.label, text: Text(name))
          }
        }
      }
      .alignmentGuide(.leading) { $0[.leading] + hang }
      .typeStyle(.body)
      .foregroundStyle(.mutedForeground)
    } value: {
    }
    .layoutNest()
    .listRowSeparator(.hidden)
  }
}
