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

    if let course,
      context.plan.next?.courses.contains(where: { $0.courseId == course.courseId }) != true
    {
      PageLink(route: .course(courseId: course.courseId, title: course.title)) {
        PlanPathLink(systemImage: "books.vertical") {
          Text(
            "See the full course", tableName: "Plan",
            comment: "Opens the Library course the plan is built from")
        }
      }
      .layoutNest()
    }
  }
}

/// Main's `PendingRedoSection`: the lessons the learner asked to redo.
struct PlanPendingRedoSection: View {
  let plan: GoalPlan

  var body: some View {
    if !plan.pendingRedos.isEmpty {
      PageSection {
        ForEach(plan.pendingRedos) { redo in
          PlanMarkedRow(title: Text(verbatim: redo.lessonTitle)) {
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
    let phases = context.plan.walkedPhases
    let open =
      (phases.first { phase in phase.chapters.contains { $0.state == .current } }
      ?? phases.first { $0.state == .current })?.index
    let rail = PathRail(phases: phases)
    let separatorStart = isStacked ? 0 : markWidth + MarkColumnMetrics.gap

    Group {
      rows(phases: phases, open: open, rail: rail)
    }
    .alignmentGuide(.rowSeparatorStart) {
      $0[explicit: .rowSeparatorStart] ?? separatorStart
    }
    .railPath()
    // As main's path: once a phase opens, every row keeps the chevron's column.
    .keepsChevronColumn(phases.contains(where: \.opens))
  }

  @ViewBuilder
  private func rows(phases: [PlanPhase], open: Int?, rail: PathRail) -> some View {
    ForEach(Array(phases.enumerated()), id: \.element.id) { position, phase in
      PlanPhaseRow(
        context: context, phase: phase, isOpen: phase.index == open, rail: rail.state(phase),
        edge: position == 0 ? .start : nil)
    }

    // The goal's flag ends the line.
    finishRow.railNode(
      context.plan.state == .finished ? .walked : .ahead, edge: phases.isEmpty ? .start : .end)
  }

  @ViewBuilder private var finishRow: some View {
    let row = PlanMarkedRow(title: Text(context.goal.displayName), titleStyle: .sectionTitle) {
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
  var opens: Bool {
    !chapters.isEmpty || checkpoint != nil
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
        header(next: own.state == .current ? own : nil, rail: rail.chapter(own.state))
      }
      .currentRow(own.state == .current, keepsSeparators: true)

      if isOpen {
        checkpointRow()
      }
    } else if !phase.opens {
      header()
    } else {
      DisclosureGroup(isExpanded: expansion) {
        chapterRows()
        checkpointRow()
      } label: {
        // Open, a phase named like one of its chapters goes by its place, so the two rows don't read
        // the same; the current phase keeps its name, as main's does.
        header(
          byPlace: isExpanded && phase.state != .current && phase.milestone == nil
            && phase.chapters.contains { Self.isSameName($0.title, phase.title) },
          rail: isExpanded && rail == .place ? .walked : rail)
      }
      .disclosureGroupStyle(.foldOnRail)
    }
  }

  @ViewBuilder
  private func chapterRows() -> some View {
    let rows = phase.chapters
    let window = planChapterWindow(states: rows.map(\.state))
    let hidden = rows.count - window.count

    let showsAll = disclosure.showsAllChapters

    ForEach(showsAll ? rows : Array(rows[window])) { chapter in
      PlanChapterRow(context: context, chapter: chapter, rail: rail.chapter(chapter.state))

      if let call = chapter.unitCall {
        PlanUnitCallRow(call: call, context: context)
          .railNode(rail.unitCall(chapter.state))
      }
    }

    if hidden > 0 {
      MoreRowsFold(
        words: foldLabel(hidden: hidden, showsAll: showsAll),
        onRail: true,
        isUnfolded: Binding {
          showsAll
        } set: { shows in
          store.setPhaseDisclosure(goalId: context.goal.id, phase: phase.index) {
            $0.showsAllChapters = shows
          }
        }
      )
      .railNode(rail.under, hasNode: false)
    }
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

  @ViewBuilder
  private func checkpointRow() -> some View {
    if let checkpoint = phase.checkpoint {
      PlanCheckpointRow(
        checkpoint: checkpoint, isLanguage: context.goal.kind == .language,
        isPlace: rail == .place && checkpoint.startable && !checkpoint.locked
      )
      .railNode(rail == .place && (!checkpoint.startable || checkpoint.locked) ? .ahead : rail)
    }
  }

  /// The phase's own chapter: a language's unit, or a course's chapter the phase is named after.
  private var ownChapter: PlanChapter? {
    guard phase.chapters.count == 1, let only = phase.chapters.first, only.chapterId != nil,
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

  private func header(next: PlanChapter? = nil, byPlace: Bool = false, rail: RailState? = nil)
    -> some View
  {
    PlanPhaseLabel(
      phase: phase, next: next, byPlace: byPlace, rail: rail ?? self.rail, edge: edge)
  }
}
/// A phase's row on the path: its mark, and what the learner can do once it's done (else its name).
private struct PlanPhaseLabel: View {
  let phase: PlanPhase
  let next: PlanChapter?
  let byPlace: Bool
  let rail: RailState
  let edge: RailEdge?

  var body: some View {
    let title = Text(byPlace ? phase.placeName : phase.label)
      .foregroundStyle(phase.state == .done ? Color.mutedForeground : Color(.foreground))

    ListRow(
      title, titleStyle: .sectionTitle, stackedLeadingSpacing: 4,
      valuePart: next?.cells?.isEmpty == false ? .glyphs : .inferred
    ) {
      if let next {
        PlanChapterMark(chapter: next, status: .next)
      } else {
        PhaseNode(progress: phase.progress)
      }
    } trailing: {
      if let cells = next?.cells, !cells.isEmpty {
        ChapterCells(cells: cells)
      }
    }
    .railNode(rail, edge: edge)
    .accessibilityElement(children: .combine)
    .accessibilityValue(Text(verbatim: spokenState))
  }

  /// "You are here" on the current phase, "Done" on one behind the learner, "In progress" on
  /// another the learner started.
  private var spokenState: String {
    switch (phase.state, phase.progress) {
    case (.current, _):
      String(
        localized: "You are here", table: "Plan", comment: "Spoken on the learner's current phase")
    case (.done, _):
      String(
        localized: "phaseDone", defaultValue: "Done", table: "Plan",
        comment: "[completion-status] Spoken on a phase the learner finished")
    case (.upcoming, .started):
      String(
        localized: "In progress", table: "Plan",
        comment: "Spoken on a phase the learner started that isn't where they are on the path")
    case (.upcoming, _):
      ""
    }
  }
}

struct PlanChapterRow: View {
  let context: PlanContext
  let chapter: PlanChapter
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
    if !chapter.skills.isEmpty {
      DisclosureGroup {
        FoldedNames(names: chapter.skills)
          .railNode(rail?.under, hasNode: false)
      } label: {
        content
      }
      .disclosureGroupStyle(.foldOnRail)
    } else if let chapterId = chapter.chapterId {
      PlanRouteLink(route: route(chapterId)) {
        content
      }
      .currentRow(chapter.state == .current, keepsSeparators: true)
    } else if chapter.far, let skillId = chapter.skillId {
      // Past the weeks the plan writes ahead: its outline is the learner's to ask for.
      Button {
        context.show(
          .farTopic(skillId: skillId, title: chapter.title, lessons: chapter.lessonsTotal))
      } label: {
        content
          .disclosureChevron()
          .paddedAsDividedRow()
      }
      .padsItselfAsDividedRow()
    } else {
      content.currentRow(chapter.state == .current, keepsSeparators: true)
    }
  }

  private var content: some View {
    let pending = chapter.writing && !chapter.far && chapter.chapterId == nil
    return ListRow(
      title, description: pending ? planNotReadyLine(lessons: 0) : nil,
      valuePart: chapter.cells?.isEmpty == false ? .glyphs : .inferred
    ) {
      PlanChapterMark(chapter: chapter, status: mark, isNode: isNode)
    } trailing: {
      if let cells = chapter.cells, !cells.isEmpty {
        ChapterCells(cells: cells)
      }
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

    if chapter.chapterId == nil, chapter.far {
      return planNotReadyLine(lessons: chapter.lessonsTotal)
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
/// more on an earlier topic (the review mark), part done (a ring).
struct PlanChapterMark: View {
  let chapter: PlanChapter
  let status: StatusMark.Status
  var isNode = false

  @ScaledMetric(relativeTo: .body) private var ring = 14.0

  static func isPlain(_ chapter: PlanChapter, status: StatusMark.Status) -> Bool {
    status == .todo && !chapter.deeper && chapter.lessonsDone == 0
  }

  var body: some View {
    if isNode {
      ChapterNode()
    } else if chapter.deeper && chapter.state == .upcoming {
      KindMark(kind: .review)
        .accessibilityHidden(true)
    } else if status == .todo && !chapter.writing && chapter.lessonsDone > 0
      && chapter.lessonsTotal > 0
    {
      GoalRing(share: Double(chapter.lessonsDone) / Double(chapter.lessonsTotal), size: ring) {}
        .markColumn()
        .accessibilityHidden(true)
    } else {
      StatusMark(status: status)
    }
  }
}

/// Main's `CheckpointRow`: the challenge that ends a phase, the learner's place once the phase's
/// lessons are done.
private struct PlanCheckpointRow: View {
  let checkpoint: PlanPhase.Checkpoint
  let isLanguage: Bool
  let isPlace: Bool

  var body: some View {
    let label = PlanChallengeLabel(
      isDone: checkpoint.state == .done, isLanguage: isLanguage, locked: checkpoint.locked)

    if let planItemId = checkpoint.planItemId {
      PlanRouteLink(route: .challenge(planItemId: planItemId)) {
        label
      }
      .currentRow(isPlace, keepsSeparators: true)
    } else {
      label
    }
  }
}

struct PlanSyllabusSection: View {
  /// The rows' width, which decides their columns, so each heading sits over its own.
  @State private var rowWidth: CGFloat = 0

  let goalKind: LearnerGoal.Kind
  let syllabus: GoalSyllabus
  var choices: [GoalPlan.ExamChoice] = []

  var body: some View {
    let pending = choices.filter { $0.subjects.isEmpty && $0.section != nil }
    let isExam = goalKind == .exam
    let showQuestions =
      syllabus.subjects.contains { ($0.questions ?? 0) > 0 }
      && syllabus.subjects.allSatisfy { $0.writtenPart != nil || ($0.questions ?? 0) > 0 }

    PageSection {
      SharedExamsNote(exams: syllabus.sharedExams)

      // Main's groups: the notice's in its order, then the optional study.
      ForEach(syllabus.subjectGroups(pending: pending.compactMap(\.section))) { group in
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
              subject: subject, isExam: isExam, showQuestions: showQuestions,
              sharedExams: syllabus.sharedExams(of: subject),
              tasks: syllabus.writtenPractice?.subject(for: subject)?.tasks,
              width: $rowWidth)
          }
        }
        ForEach(pending.filter { $0.section == group.name }) { choice in
          LabeledContent {
            HStack(spacing: 6) {
              Image(systemName: "circle.dashed").accessibilityHidden(true)
              Text("Not set", tableName: "Plan", comment: "An exam choice not made yet")
            }
            .foregroundStyle(.mutedForeground)
          } label: {
            Text(choice.group)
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

/// Phones list the study places nowhere else, so the Plan's "More" leads to the lessons done and
/// saved and to the chapters' mind maps, drawn as its other places are.
struct PlanStudyPlaceRows: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(\.tabBarPlacement) private var tabBarPlacement

  var body: some View {
    if tabBarPlacement?.listsStudyPlaces != true, let places = learner.summary.value?.places {
      if places.lessons {
        PageLink(route: .lessons()) {
          ListRow(
            Text(
              "Your lessons", tableName: "Plan",
              comment: "Opens the page of the lessons the learner finished or saved")
          ) {
            Image(systemName: AppTab.lessons.systemImage)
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
  var showQuestions = false
  var sharedExams: [GoalSyllabus.SharedExam] = []
  let tasks: [WrittenTaskFact]?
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
    let measured =
      subject.notPlannedReason == nil && !subject.isExtra && (!isExam || subject.preparation != nil)
    let shownShare = subject.isExtra ? nil : (measured ? share : subject.preparation)
    let shareWidth = Self.shareWidth(dynamicTypeSize: dynamicTypeSize, legibility: legibilityWeight)

    RowLayout {
    } words: {
      if isStacked || dynamicTypeSize.isAccessibilitySize {
        VStack(alignment: .leading, spacing: measured ? 6 : 2) {
          name
          if measured { bar } else { note }
        }
      } else {
        HStack(spacing: Self.columnGap) {
          name
            .frame(maxWidth: .infinity, alignment: .leading)

          if showQuestions && width >= Self.questionsFrom {
            questions
              .frame(width: Self.questionsWidth, alignment: .trailing)
          }

          if measured {
            bar.frame(width: Self.barWidth(width))
          } else {
            note
              .frame(
                minWidth: width >= Self.questionsFrom
                  ? Self.barWidth(width) + (shownShare == nil ? shareWidth + 12 : 0) : nil,
                alignment: .leading)
          }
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

  private var note: some View {
    Group {
      if subject.notPlannedReason == "skipped" {
        Text("Skipped\u{00A0}· your choice", tableName: "Plan")
      } else if let reason = subject.notPlannedReason {
        planOutsideReason(reason, module: !isExam)
      } else if isExam && !subject.isExtra && subject.preparation == nil {
        Text("Not measured yet", tableName: "Plan")
      } else {
        Text("\(subject.lessonsDone) of \(subject.lessonsTotal) lessons", tableName: "Plan")
      }
    }
    .typeStyle(.meta)
    .foregroundStyle(.mutedForeground)
    .layoutPart(.note)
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

      if subject.questions == nil, let tasks, !tasks.isEmpty {
        Text(tasks.map(\.label).joined(separator: " · "))
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
      }

      AlsoInExams(exams: sharedExams)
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

/// Main's `useWritingLine`: a topic not outlined yet says about how many lessons it has, else
/// "Not ready yet".
func planNotReadyLine(lessons: Int) -> Text {
  guard lessons > 0 else {
    return Text(
      "Not ready yet", tableName: "Plan",
      comment: "[topic-status] A topic whose lessons aren't ready")
  }

  return Text(verbatim: planLessonCount(lessons))
}

/// Main's `useWritingLine`: a topic not written yet, a far one by about how many lessons it has,
/// any other "Not ready yet".
func writingLine(far: Bool, lessons: Int?) -> Text? {
  far ? farTopicLine(lessons: lessons) : planNotReadyLine(lessons: 0)
}

/// Main's `useFarTopicLine`: how many lessons a topic will have, before they're outlined.
func farTopicLine(lessons: Int?) -> Text? {
  lessons.map { Text(verbatim: planLessonCount($0)) }
}

/// Mirrors main's `getChapterWindow`: four chapters from the one before the next.
func planChapterWindow(states: [PlanChapter.State]) -> Range<Int> {
  let shown = 4
  let focus = states.firstIndex(of: .current) ?? states.firstIndex { $0 != .done } ?? -1
  let start = max(0, min(max(0, focus - 1), states.count - shown))

  return start..<min(states.count, start + shown)
}

/// A path row with a mark: the goal's finish, a lesson to redo.
struct PlanMarkedRow<Mark: View>: View {
  let title: Text
  var titleStyle = TypeStyle.rowTitle
  @ViewBuilder let mark: Mark

  var body: some View {
    ListRow(title, titleStyle: titleStyle) {
      mark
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
  let isDone: Bool
  let isLanguage: Bool
  var locked = false

  var body: some View {
    ListRow(
      name.foregroundStyle(isDone ? Color.mutedForeground : Color(.foreground))
    ) {
      PhaseCheckpointMark(isLanguage: isLanguage)
    } trailing: {
      if locked && !isDone {
        Image(systemName: "lock.fill").accessibilityLabel(CallStartFooter.lockedTitle)
      } else if isDone {
        Text("Won", tableName: "Plan", comment: "A phase challenge the learner won")
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
      }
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
